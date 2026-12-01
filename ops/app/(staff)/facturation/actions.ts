"use server";

import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";
import {
  docHref,
  dueDateFor,
  isPaymentTerm,
  nextInvoiceNumber,
  recomputeInvoiceTotals,
  VAT_RATES,
  DOC_LIST_PATH,
  type DocKind,
} from "@/lib/invoicing";
import { optStr, parseAmountToMinor, parseDate, str } from "@/lib/format";

// Invoicing is oversight-level money work — Manager+ for every mutation, same floor as the
// existing Payments ledger. Every action re-checks the role itself (see lib/session.ts).

function refresh(invoiceId?: string) {
  revalidatePath("/facturation", "layout");
  if (invoiceId) revalidatePath(`/facturation/factures/${invoiceId}`);
  revalidatePath("/", "layout");
}

async function draftOrThrow(invoiceId: string) {
  const inv = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
  if (inv.status !== "draft") throw new Error("Only a draft can be edited — issue a credit note instead.");
  return inv;
}

const CREATABLE: DocKind[] = ["invoice", "purchase_order", "delivery_note"];
function readKind(formData: FormData): DocKind {
  const k = str(formData.get("kind"));
  return (CREATABLE as string[]).includes(k) ? (k as DocKind) : "invoice";
}

// What a new document inherits from the customer's billing profile (Facturation › Clients):
// identity, currency, payment terms and VAT status. A field left blank on the profile falls back
// to the last document sent to this customer, so older clients invoiced before profiles existed
// still never need retyping. The values are copied onto the document — editing the client later
// never rewrites a document already issued.
async function clientDefaults(customerId: string) {
  const [customer, last] = await Promise.all([
    prisma.customer.findUniqueOrThrow({ where: { id: customerId } }),
    prisma.invoice.findFirst({
      where: { customerId, OR: [{ clientIce: { not: null } }, { clientAddress: { not: null } }] },
      orderBy: { createdAt: "desc" },
      select: { clientIce: true, clientAddress: true },
    }),
  ]);
  return {
    customer,
    clientName: customer.name,
    clientIce: customer.ice ?? last?.clientIce ?? null,
    clientAddress: customer.address ?? last?.clientAddress ?? null,
    currency: customer.currency ?? null,
    paymentTerms: isPaymentTerm(customer.paymentTerms) ? customer.paymentTerms : null,
    vatExempt: customer.vatApplicable === false,
  };
}

export async function createDocument(formData: FormData) {
  await requireRole("manager");
  const kind = readKind(formData);
  const source = str(formData.get("source"));
  const issueDate = new Date();
  let invoiceId: string;

  if (source === "booking") {
    const bookingId = str(formData.get("bookingId"));
    if (!bookingId) throw new Error("Choose a booking.");
    const booking = await prisma.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: {
        trip: { include: { customer: true } },
        quote: { include: { lines: { include: { travelProduct: true }, orderBy: { sortOrder: "asc" } } } },
      },
    });
    const quote = booking.quote;
    const d = await clientDefaults(booking.trip.customerId);
    // Lines carry the quote's own currency; a line priced in another currency is converted with
    // the rate already resolved on the quote, never silently reinterpreted.
    const toQuoteCurrency = (minor: number, line: { currency: string | null; fxRateToQuoteCurrency: number | null }) =>
      !line.currency || line.currency === quote.currency || line.fxRateToQuoteCurrency == null
        ? minor
        : Math.round(minor * line.fxRateToQuoteCurrency);
    const fmtDay = (day: Date | null) => (day ? day.toLocaleDateString("fr-FR") : null);
    const notes = [booking.trip.reference ? `Dossier ${booking.trip.reference}` : null, d.vatExempt ? "Client exonéré de TVA." : null].filter(Boolean).join("\n");
    const inv = await prisma.invoice.create({
      data: {
        kind,
        customerId: booking.trip.customerId,
        tripId: booking.tripId,
        clientName: d.clientName,
        clientIce: d.clientIce,
        clientAddress: d.clientAddress,
        paymentTerms: d.paymentTerms,
        issueDate,
        dueDate: kind === "invoice" ? dueDateFor(issueDate, d.paymentTerms) : null,
        currency: quote.currency,
        // A booking invoice resells travel services — the travel-agency margin scheme by default.
        vatRegime: "margin",
        notes: notes || null,
        lines: {
          create: quote.lines.map((l, i) => {
            const dates = [fmtDay(l.startDate), fmtDay(l.endDate)].filter(Boolean).join(" → ");
            return {
              description: dates ? `${l.travelProduct.nameFr ?? l.travelProduct.name} (${dates})` : (l.travelProduct.nameFr ?? l.travelProduct.name),
              quantity: l.quantity,
              unitPriceMinor: toQuoteCurrency(l.sellingPriceMinor, l),
              unitCostMinor: toQuoteCurrency(l.netCostMinor, l),
              vatRate: d.vatExempt ? 0 : 20,
              sortOrder: i,
            };
          }),
        },
      },
    });
    invoiceId = inv.id;
  } else {
    let customerId = str(formData.get("customerId"));
    const newName = str(formData.get("newCustomerName"));
    if (!customerId && newName) {
      const c = await prisma.customer.create({ data: { name: newName } });
      customerId = c.id;
    }
    if (!customerId) throw new Error("Choose a customer or type a new customer name.");
    const d = await clientDefaults(customerId);
    const inv = await prisma.invoice.create({
      data: {
        kind,
        customerId,
        clientName: d.clientName,
        clientIce: d.clientIce,
        clientAddress: d.clientAddress,
        paymentTerms: d.paymentTerms,
        issueDate,
        dueDate: kind === "invoice" ? dueDateFor(issueDate, d.paymentTerms) : null,
        currency: d.currency ?? "MAD",
        vatRegime: "standard",
        notes: d.vatExempt ? "Client exonéré de TVA." : null,
      },
    });
    invoiceId = inv.id;
  }

  await recomputeInvoiceTotals(invoiceId);
  refresh(invoiceId);
  redirect(docHref(kind, invoiceId));
}

// Purchase order → delivery note → invoice (or purchase order → invoice directly). The new
// document starts as a draft carrying the same customer snapshot and lines, points back to its
// source, and the source is marked "converted" so the lists show what's still to process.
export async function convertDocument(formData: FormData) {
  await requireRole("manager");
  const id = str(formData.get("invoiceId"));
  const target = str(formData.get("target")) === "delivery_note" ? "delivery_note" : "invoice";
  const src = await prisma.invoice.findUniqueOrThrow({ where: { id }, include: { lines: { orderBy: { sortOrder: "asc" } } } });
  const allowed =
    (src.kind === "purchase_order" && (target === "delivery_note" || target === "invoice")) ||
    (src.kind === "delivery_note" && target === "invoice");
  if (!allowed) throw new Error("This document can't be converted that way.");
  if (src.status !== "issued" && src.status !== "converted") throw new Error("Issue the document before converting it.");
  const issueDate = new Date();
  const ref = src.number ? `Réf. ${src.number}` : null;
  const notes = [src.notes, ref].filter(Boolean).join("\n") || null;
  const doc = await prisma.invoice.create({
    data: {
      kind: target,
      customerId: src.customerId,
      tripId: src.tripId,
      sourceId: src.id,
      clientName: src.clientName,
      clientIce: src.clientIce,
      clientAddress: src.clientAddress,
      paymentTerms: src.paymentTerms,
      issueDate,
      dueDate: target === "invoice" ? dueDateFor(issueDate, src.paymentTerms) : null,
      currency: src.currency,
      vatRegime: src.vatRegime,
      notes,
      lines: {
        create: src.lines.map((l) => ({
          description: l.description,
          quantity: l.quantity,
          unitPriceMinor: l.unitPriceMinor,
          unitCostMinor: l.unitCostMinor,
          vatRate: l.vatRate,
          sortOrder: l.sortOrder,
        })),
      },
    },
  });
  await prisma.invoice.update({ where: { id: src.id }, data: { status: "converted" } });
  await recomputeInvoiceTotals(doc.id);
  refresh(doc.id);
  redirect(docHref(target, doc.id));
}

// A source document goes back to "issued" once nothing live is derived from it any more (its
// derived draft was deleted, or the derived document was cancelled).
async function releaseSource(sourceId: string | null) {
  if (!sourceId) return;
  const live = await prisma.invoice.count({ where: { sourceId, status: { not: "cancelled" } } });
  if (live === 0) await prisma.invoice.updateMany({ where: { id: sourceId, status: "converted" }, data: { status: "issued" } });
}

export async function updateInvoiceHeader(formData: FormData) {
  await requireRole("manager");
  const id = str(formData.get("invoiceId"));
  const current = await draftOrThrow(id);
  const issueDate = parseDate(formData.get("issueDate")) ?? new Date();
  const terms = isPaymentTerm(str(formData.get("paymentTerms"))) ? str(formData.get("paymentTerms")) : null;
  const regime = str(formData.get("vatRegime")) === "margin" ? "margin" : "standard";
  await prisma.invoice.update({
    where: { id },
    data: {
      clientName: str(formData.get("clientName")) || "—",
      clientIce: optStr(formData.get("clientIce")),
      clientAddress: optStr(formData.get("clientAddress")),
      issueDate,
      // Left blank on an invoice, the due date follows from the payment terms.
      dueDate: parseDate(formData.get("dueDate")) ?? (current.kind === "invoice" && terms ? dueDateFor(issueDate, terms) : null),
      currency: (str(formData.get("currency")) || "MAD").toUpperCase().slice(0, 3),
      paymentTerms: isPaymentTerm(str(formData.get("paymentTerms"))) ? str(formData.get("paymentTerms")) : null,
      vatRegime: regime,
      notes: optStr(formData.get("notes")),
    },
  });
  await recomputeInvoiceTotals(id);
  refresh(id);
}

function readLine(formData: FormData) {
  const description = str(formData.get("description"));
  const quantity = Math.max(1, Math.round(Number(formData.get("quantity")) || 1));
  const unitPriceMinor = parseAmountToMinor(formData.get("unitPrice"));
  const unitCostMinor = parseAmountToMinor(formData.get("unitCost")) || 0;
  const vatRaw = Number(formData.get("vatRate"));
  const vatRate = (VAT_RATES as readonly number[]).includes(vatRaw) ? vatRaw : 20;
  if (!description) throw new Error("A description is required.");
  if (!Number.isFinite(unitPriceMinor) || unitPriceMinor < 0) throw new Error("Enter a valid unit price.");
  if (!Number.isFinite(unitCostMinor) || unitCostMinor < 0) throw new Error("Enter a valid cost.");
  return { description, quantity, unitPriceMinor, unitCostMinor, vatRate };
}

export async function addInvoiceLine(formData: FormData) {
  await requireRole("manager");
  const invoiceId = str(formData.get("invoiceId"));
  await draftOrThrow(invoiceId);
  const count = await prisma.invoiceLine.count({ where: { invoiceId } });
  await prisma.invoiceLine.create({ data: { invoiceId, ...readLine(formData), sortOrder: count } });
  await recomputeInvoiceTotals(invoiceId);
  refresh(invoiceId);
}

export async function updateInvoiceLine(formData: FormData) {
  await requireRole("manager");
  const lineId = str(formData.get("lineId"));
  const line = await prisma.invoiceLine.findUniqueOrThrow({ where: { id: lineId } });
  await draftOrThrow(line.invoiceId);
  await prisma.invoiceLine.update({ where: { id: lineId }, data: readLine(formData) });
  await recomputeInvoiceTotals(line.invoiceId);
  refresh(line.invoiceId);
}

export async function removeInvoiceLine(formData: FormData) {
  await requireRole("manager");
  const lineId = str(formData.get("lineId"));
  const line = await prisma.invoiceLine.findUniqueOrThrow({ where: { id: lineId } });
  await draftOrThrow(line.invoiceId);
  await prisma.invoiceLine.delete({ where: { id: lineId } });
  await recomputeInvoiceTotals(line.invoiceId);
  refresh(line.invoiceId);
}

// Draft → issued: the document gets its definitive number and is frozen. The number is read and
// written inside one transaction and the column is unique, so two people issuing at the same
// second can't both take the same number — the loser retries with the next one.
export async function issueInvoice(formData: FormData) {
  await requireRole("manager");
  const id = str(formData.get("invoiceId"));
  const inv = await draftOrThrow(id);
  const lines = await prisma.invoiceLine.count({ where: { invoiceId: id } });
  if (lines === 0) throw new Error("Add at least one line before issuing.");
  const year = inv.issueDate.getFullYear();
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await prisma.$transaction(async (tx) => {
        const number = await nextInvoiceNumber(inv.kind, year);
        await tx.invoice.update({ where: { id }, data: { number, status: "issued", issuedAt: new Date() } });
      });
      break;
    } catch (e) {
      if (attempt === 4) throw e;
    }
  }
  await recomputeInvoiceTotals(id);
  refresh(id);
}

export async function deleteDraftInvoice(formData: FormData) {
  await requireRole("manager");
  const id = str(formData.get("invoiceId"));
  const inv = await draftOrThrow(id);
  await prisma.invoice.delete({ where: { id } });
  await releaseSource(inv.sourceId);
  refresh();
  redirect(DOC_LIST_PATH[inv.kind as DocKind] ?? "/facturation/factures");
}

// Cancelling is for a mistake caught before any money moved; once paid, the correction is a
// credit note so the issued number stays in the books.
export async function cancelInvoice(formData: FormData) {
  await requireRole("manager");
  const id = str(formData.get("invoiceId"));
  const payments = await prisma.invoicePayment.count({ where: { invoiceId: id } });
  if (payments > 0) throw new Error("This invoice has payments — create a credit note instead.");
  const derived = await prisma.invoice.count({ where: { sourceId: id, status: { not: "cancelled" } } });
  if (derived > 0) throw new Error("This document has already been converted — cancel the document made from it first.");
  const inv = await prisma.invoice.update({ where: { id }, data: { status: "cancelled" } });
  await releaseSource(inv.sourceId);
  refresh(id);
}

export async function createCreditNote(formData: FormData) {
  await requireRole("manager");
  const id = str(formData.get("invoiceId"));
  const inv = await prisma.invoice.findUniqueOrThrow({ where: { id }, include: { lines: true } });
  if (inv.kind !== "invoice" || inv.status === "draft") throw new Error("Only an issued invoice can be credited.");
  const credit = await prisma.invoice.create({
    data: {
      kind: "credit_note",
      customerId: inv.customerId,
      tripId: inv.tripId,
      creditedInvoiceId: inv.id,
      clientName: inv.clientName,
      clientIce: inv.clientIce,
      clientAddress: inv.clientAddress,
      paymentTerms: inv.paymentTerms,
      currency: inv.currency,
      vatRegime: inv.vatRegime,
      notes: inv.number ? `Avoir sur la facture ${inv.number}` : null,
      lines: {
        create: inv.lines.map((l) => ({
          description: l.description,
          quantity: l.quantity,
          unitPriceMinor: l.unitPriceMinor,
          unitCostMinor: l.unitCostMinor,
          vatRate: l.vatRate,
          sortOrder: l.sortOrder,
        })),
      },
    },
  });
  await recomputeInvoiceTotals(credit.id);
  refresh(credit.id);
  redirect(`/facturation/factures/${credit.id}`);
}

export async function addInvoicePayment(formData: FormData) {
  await requireRole("manager");
  const invoiceId = str(formData.get("invoiceId"));
  const inv = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { payments: true } });
  if (inv.kind !== "invoice") throw new Error("Payments are recorded on invoices only.");
  if (inv.status === "draft" || inv.status === "cancelled") throw new Error("Issue the invoice before recording a payment.");
  const amountMinor = parseAmountToMinor(formData.get("amount"));
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) throw new Error("Enter a positive amount.");
  const method = ["transfer", "cash", "check", "card", "other"].includes(str(formData.get("method"))) ? str(formData.get("method")) : "transfer";
  await prisma.invoicePayment.create({
    data: {
      invoiceId,
      amountMinor,
      method,
      paidAt: parseDate(formData.get("paidAt")) ?? new Date(),
      reference: optStr(formData.get("reference")),
    },
  });
  const paid = inv.payments.reduce((s, p) => s + p.amountMinor, 0) + amountMinor;
  if (paid >= inv.totalTtcMinor) await prisma.invoice.update({ where: { id: invoiceId }, data: { status: "paid" } });
  refresh(invoiceId);
}

export async function deleteInvoicePayment(formData: FormData) {
  await requireRole("manager");
  const paymentId = str(formData.get("paymentId"));
  const p = await prisma.invoicePayment.delete({ where: { id: paymentId } });
  const inv = await prisma.invoice.findUniqueOrThrow({ where: { id: p.invoiceId }, include: { payments: true } });
  const paid = inv.payments.reduce((s, x) => s + x.amountMinor, 0);
  if (inv.status === "paid" && paid < inv.totalTtcMinor) await prisma.invoice.update({ where: { id: inv.id }, data: { status: "issued" } });
  refresh(inv.id);
}
