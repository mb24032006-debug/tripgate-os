"use server";

import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";
import { nextInvoiceNumber, recomputeInvoiceTotals, VAT_RATES } from "@/lib/invoicing";
import { optStr, parseAmountToMinor, parseDate, str } from "@/lib/format";

// Invoicing is oversight-level money work — Manager+ for every mutation, same floor as the
// existing Payments ledger. Every action re-checks the role itself (see lib/session.ts).

const DEFAULT_TERMS_DAYS = 30;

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

// The last ICE/address used for this customer — so a repeat business client never has to be
// retyped. Customer itself carries no ICE column (that would mean altering a table the travel
// engine owns); the invoice history is the source.
async function lastClientIdentity(customerId: string) {
  const last = await prisma.invoice.findFirst({
    where: { customerId, OR: [{ clientIce: { not: null } }, { clientAddress: { not: null } }] },
    orderBy: { createdAt: "desc" },
    select: { clientIce: true, clientAddress: true },
  });
  return { clientIce: last?.clientIce ?? null, clientAddress: last?.clientAddress ?? null };
}

export async function createInvoice(formData: FormData) {
  await requireRole("manager");
  const source = str(formData.get("source"));
  const issueDate = new Date();
  const dueDate = new Date(issueDate.getTime() + DEFAULT_TERMS_DAYS * 86_400_000);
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
    const identity = await lastClientIdentity(booking.trip.customerId);
    // Lines carry the quote's own currency; a line priced in another currency is converted with
    // the rate already resolved on the quote, never silently reinterpreted.
    const toQuoteCurrency = (minor: number, line: { currency: string | null; fxRateToQuoteCurrency: number | null }) =>
      !line.currency || line.currency === quote.currency || line.fxRateToQuoteCurrency == null
        ? minor
        : Math.round(minor * line.fxRateToQuoteCurrency);
    const fmtDay = (d: Date | null) => (d ? d.toLocaleDateString("fr-FR") : null);
    const inv = await prisma.invoice.create({
      data: {
        customerId: booking.trip.customerId,
        tripId: booking.tripId,
        clientName: booking.trip.customer.name,
        ...identity,
        issueDate,
        dueDate,
        currency: quote.currency,
        // A booking invoice resells travel services — the travel-agency margin scheme by default.
        vatRegime: "margin",
        notes: booking.trip.reference ? `Dossier ${booking.trip.reference}` : null,
        lines: {
          create: quote.lines.map((l, i) => {
            const dates = [fmtDay(l.startDate), fmtDay(l.endDate)].filter(Boolean).join(" → ");
            return {
              description: dates ? `${l.travelProduct.nameFr ?? l.travelProduct.name} (${dates})` : (l.travelProduct.nameFr ?? l.travelProduct.name),
              quantity: l.quantity,
              unitPriceMinor: toQuoteCurrency(l.sellingPriceMinor, l),
              unitCostMinor: toQuoteCurrency(l.netCostMinor, l),
              vatRate: 20,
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
    const customer = await prisma.customer.findUniqueOrThrow({ where: { id: customerId } });
    const identity = await lastClientIdentity(customerId);
    const inv = await prisma.invoice.create({
      data: { customerId, clientName: customer.name, ...identity, issueDate, dueDate, vatRegime: "standard" },
    });
    invoiceId = inv.id;
  }

  await recomputeInvoiceTotals(invoiceId);
  refresh(invoiceId);
  redirect(`/facturation/factures/${invoiceId}`);
}

export async function updateInvoiceHeader(formData: FormData) {
  await requireRole("manager");
  const id = str(formData.get("invoiceId"));
  await draftOrThrow(id);
  const regime = str(formData.get("vatRegime")) === "margin" ? "margin" : "standard";
  await prisma.invoice.update({
    where: { id },
    data: {
      clientName: str(formData.get("clientName")) || "—",
      clientIce: optStr(formData.get("clientIce")),
      clientAddress: optStr(formData.get("clientAddress")),
      issueDate: parseDate(formData.get("issueDate")) ?? new Date(),
      dueDate: parseDate(formData.get("dueDate")),
      currency: (str(formData.get("currency")) || "MAD").toUpperCase().slice(0, 3),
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
  await draftOrThrow(id);
  await prisma.invoice.delete({ where: { id } });
  refresh();
  redirect("/facturation/factures");
}

// Cancelling is for a mistake caught before any money moved; once paid, the correction is a
// credit note so the issued number stays in the books.
export async function cancelInvoice(formData: FormData) {
  await requireRole("manager");
  const id = str(formData.get("invoiceId"));
  const payments = await prisma.invoicePayment.count({ where: { invoiceId: id } });
  if (payments > 0) throw new Error("This invoice has payments — create a credit note instead.");
  await prisma.invoice.update({ where: { id }, data: { status: "cancelled" } });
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
