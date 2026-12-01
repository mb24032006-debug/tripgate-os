import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import type { Locale } from "./i18n";

// The one place invoice money is computed — the editor, the printable invoice, the totals frozen on
// the Invoice row and every dashboard read the same functions, the same discipline lib/money.ts's
// computeQuoteTotal established for quotes.

export type VatRegime = "standard" | "margin";
export const VAT_RATES = [20, 10, 0] as const;

// Document kinds sharing the Invoice table. Only BILLING_KINDS carry money owed: they feed
// receivables, accounting and dashboards. Purchase orders and delivery notes are commercial
// documents that lead to an invoice.
export const BILLING_KINDS = ["invoice", "credit_note"] as const;
export const DOC_KINDS = ["invoice", "credit_note", "purchase_order", "delivery_note"] as const;
export type DocKind = (typeof DOC_KINDS)[number];
export const DOC_PREFIX: Record<DocKind, string> = { invoice: "FA", credit_note: "AV", purchase_order: "BC", delivery_note: "BL" };
// List page of each kind (detail pages all live under /facturation/factures/[id]).
export const DOC_LIST_PATH: Record<DocKind, string> = {
  invoice: "/facturation/factures",
  credit_note: "/facturation/avoirs",
  purchase_order: "/facturation/bons-de-commande",
  delivery_note: "/facturation/bons-de-livraison",
};
// Detail page of a document — purchase orders and delivery notes open under their own list so the
// sidebar keeps the right entry highlighted; invoices and credit notes share /factures.
export function docHref(kind: string, id: string): string {
  if (kind === "purchase_order") return `/facturation/bons-de-commande/${id}`;
  if (kind === "delivery_note") return `/facturation/bons-de-livraison/${id}`;
  return `/facturation/factures/${id}`;
}
export function isBillingKind(kind: string): boolean {
  return kind === "invoice" || kind === "credit_note";
}
export function isDocKind(k: string | null | undefined): k is DocKind {
  return !!k && (DOC_KINDS as readonly string[]).includes(k);
}

// Payment terms (modalités de paiement) — the code is stored on the client and snapshotted on
// each document; the due date follows from it.
export const PAYMENT_TERMS = ["on_receipt", "days_15", "days_30", "days_45", "days_60", "days_90", "eom_30", "deposit_50"] as const;
export type PaymentTerm = (typeof PAYMENT_TERMS)[number];
export function isPaymentTerm(v: string | null | undefined): v is PaymentTerm {
  return !!v && (PAYMENT_TERMS as readonly string[]).includes(v);
}
export function dueDateFor(issueDate: Date, term: string | null | undefined): Date {
  const d = new Date(issueDate);
  switch (term) {
    case "on_receipt":
    case "deposit_50":
      return d;
    case "days_15":
      d.setDate(d.getDate() + 15);
      return d;
    case "days_45":
      d.setDate(d.getDate() + 45);
      return d;
    case "days_60":
      d.setDate(d.getDate() + 60);
      return d;
    case "days_90":
      d.setDate(d.getDate() + 90);
      return d;
    case "eom_30": {
      // 30 days, then to the end of that month.
      d.setDate(d.getDate() + 30);
      return new Date(d.getFullYear(), d.getMonth() + 1, 0, 12);
    }
    case "days_30":
    default:
      d.setDate(d.getDate() + 30);
      return d;
  }
}

export const CLIENT_TYPES = ["company", "key_account", "administration", "association", "individual", "other"] as const;
export const CURRENCIES = ["MAD", "EUR", "USD", "SAR"] as const;
// Client types whose invoices must carry their ICE (flagged when it's missing).
export const ICE_EXPECTED = new Set<string>(["company", "key_account", "administration"]);

type LineInput = { quantity: number; unitPriceMinor: number; vatRate: number; unitCostMinor: number };
export type LineAmounts = { htMinor: number; vatMinor: number; ttcMinor: number; costMinor: number };

// standard: the unit price is excluding VAT; VAT = HT × rate.
// margin (travel-agency scheme): the unit price is all-inclusive; VAT is due only on the margin,
// VAT = (price − cost) × rate / (100 + rate), never negative. HT is then derived as TTC − VAT.
export function lineAmounts(line: LineInput, regime: string): LineAmounts {
  const qty = line.quantity || 0;
  const costMinor = line.unitCostMinor * qty;
  if (regime === "margin") {
    const ttcMinor = line.unitPriceMinor * qty;
    const margin = Math.max(0, ttcMinor - costMinor);
    const vatMinor = Math.round((margin * line.vatRate) / (100 + line.vatRate));
    return { htMinor: ttcMinor - vatMinor, vatMinor, ttcMinor, costMinor };
  }
  const htMinor = line.unitPriceMinor * qty;
  const vatMinor = Math.round((htMinor * line.vatRate) / 100);
  return { htMinor, vatMinor, ttcMinor: htMinor + vatMinor, costMinor };
}

export function invoiceTotals(lines: LineInput[], regime: string) {
  const totals = { htMinor: 0, vatMinor: 0, ttcMinor: 0, costMinor: 0 };
  const byRate = new Map<number, { baseMinor: number; vatMinor: number }>();
  for (const l of lines) {
    const a = lineAmounts(l, regime);
    totals.htMinor += a.htMinor;
    totals.vatMinor += a.vatMinor;
    totals.ttcMinor += a.ttcMinor;
    totals.costMinor += a.costMinor;
    const r = byRate.get(l.vatRate) ?? { baseMinor: 0, vatMinor: 0 };
    r.baseMinor += regime === "margin" ? Math.max(0, a.ttcMinor - a.costMinor) - a.vatMinor : a.htMinor;
    r.vatMinor += a.vatMinor;
    byRate.set(l.vatRate, r);
  }
  // Margin before VAT: what the agency actually keeps once suppliers and VAT are paid.
  const marginMinor = totals.htMinor - totals.costMinor;
  return { ...totals, marginMinor, byRate: [...byRate.entries()].sort((a, b) => b[0] - a[0]) };
}

export async function recomputeInvoiceTotals(invoiceId: string) {
  const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { lines: true } });
  const t = invoiceTotals(invoice.lines, invoice.vatRegime);
  await prisma.invoice.update({
    where: { id: invoiceId },
    data: { totalHtMinor: t.htMinor, totalVatMinor: t.vatMinor, totalTtcMinor: t.ttcMinor, totalCostMinor: t.costMinor },
  });
}

// FA-2026-0001 / AV-… / BC-… / BL-… — one gap-free sequence per kind per year, assigned only at issue.
export async function nextInvoiceNumber(kind: string, year: number): Promise<string> {
  const prefix = `${isDocKind(kind) ? DOC_PREFIX[kind] : "FA"}-${year}-`;
  const last = await prisma.invoice.findFirst({
    where: { number: { startsWith: prefix } },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const n = last?.number ? Number(last.number.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(n).padStart(4, "0")}`;
}

export type DisplayStatus = "draft" | "issued" | "partial" | "paid" | "overdue" | "cancelled" | "converted";

// Stored status says where the document is in its life (draft → issued → paid / cancelled); the
// displayed one also folds in payments received and the due date, which change on their own.
export function displayStatus(
  inv: { status: string; dueDate: Date | null; totalTtcMinor: number; kind: string },
  paidMinor: number,
  now = new Date(),
): DisplayStatus {
  if (inv.status === "draft" || inv.status === "cancelled") return inv.status;
  // Purchase orders / delivery notes: issued, then "converted" once the next document exists.
  if (inv.kind === "purchase_order" || inv.kind === "delivery_note") return inv.status === "converted" ? "converted" : "issued";
  if (inv.status === "paid" || (inv.totalTtcMinor > 0 && paidMinor >= inv.totalTtcMinor)) return "paid";
  if (inv.kind === "invoice" && inv.dueDate && inv.dueDate.getTime() < now.getTime()) return "overdue";
  if (paidMinor > 0) return "partial";
  return "issued";
}

export function sumPaid(payments: { amountMinor: number }[]): number {
  return payments.reduce((s, p) => s + p.amountMinor, 0);
}

export const STATUS_BADGE: Record<DisplayStatus, string> = {
  draft: "",
  issued: "int",
  partial: "warn",
  paid: "success",
  overdue: "danger",
  cancelled: "",
  converted: "success",
};

// ---------------------------------------------------------------------------------------------
// Amount in words — Moroccan invoices customarily close with "Arrêtée la présente facture à la
// somme de …". Traditional French spelling (hyphens below 100, "et un", agreement of
// "quatre-vingts"/"cents" only at the end of a group).
// ---------------------------------------------------------------------------------------------
const UNITS_FR = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
const TENS_FR = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante"];

function frBelow100(n: number): string {
  if (n <= 16) return UNITS_FR[n];
  if (n < 20) return `dix-${UNITS_FR[n - 10]}`;
  if (n < 70) {
    const t = Math.floor(n / 10), u = n % 10;
    if (u === 0) return TENS_FR[t];
    if (u === 1) return `${TENS_FR[t]} et un`;
    return `${TENS_FR[t]}-${UNITS_FR[u]}`;
  }
  if (n < 80) {
    if (n === 71) return "soixante et onze";
    return `soixante-${frBelow100(n - 60)}`;
  }
  if (n === 80) return "quatre-vingts";
  return `quatre-vingt-${frBelow100(n - 80)}`;
}

function frBelow1000(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  let s = "";
  if (h === 1) s = "cent";
  else if (h > 1) s = `${UNITS_FR[h]} cent${r === 0 ? "s" : ""}`;
  if (r > 0) s = s ? `${s} ${frBelow100(r)}` : frBelow100(r);
  return s;
}

export function numberToFrench(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "zéro";
  const parts: string[] = [];
  const billions = Math.floor(n / 1e9), millions = Math.floor((n % 1e9) / 1e6), thousands = Math.floor((n % 1e6) / 1000), rest = n % 1000;
  if (billions) parts.push(`${frBelow1000(billions)} milliard${billions > 1 ? "s" : ""}`);
  if (millions) parts.push(`${frBelow1000(millions)} million${millions > 1 ? "s" : ""}`);
  if (thousands) {
    // "mille" is invariable, and "quatre-vingts"/"cents" lose their -s before it.
    const t = thousands === 1 ? "" : frBelow1000(thousands).replace(/(cents|vingts)$/, (m) => m.slice(0, -1));
    parts.push(t ? `${t} mille` : "mille");
  }
  if (rest) parts.push(frBelow1000(rest));
  return parts.join(" ");
}

const ONES_EN = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS_EN = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function enBelow1000(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES_EN[h]} hundred`);
  if (r) parts.push(r < 20 ? ONES_EN[r] : `${TENS_EN[Math.floor(r / 10)]}${r % 10 ? `-${ONES_EN[r % 10]}` : ""}`);
  return parts.join(" and ");
}
export function numberToEnglish(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "zero";
  const scales: [number, string][] = [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"]];
  const parts: string[] = [];
  for (const [v, name] of scales) {
    if (n >= v) {
      parts.push(`${enBelow1000(Math.floor(n / v))} ${name}`);
      n %= v;
    }
  }
  if (n) parts.push(enBelow1000(n));
  return parts.join(" ");
}

const CURRENCY_WORDS: Record<string, { fr: [string, string]; en: [string, string]; cents: { fr: string; en: string } }> = {
  MAD: { fr: ["dirham", "dirhams"], en: ["dirham", "dirhams"], cents: { fr: "centimes", en: "centimes" } },
  EUR: { fr: ["euro", "euros"], en: ["euro", "euros"], cents: { fr: "centimes", en: "cents" } },
  USD: { fr: ["dollar", "dollars"], en: ["dollar", "dollars"], cents: { fr: "cents", en: "cents" } },
  SAR: { fr: ["riyal", "riyals"], en: ["riyal", "riyals"], cents: { fr: "halalas", en: "halalas" } },
};

export function amountInWords(amountMinor: number, currency: string, locale: Locale): string {
  const whole = Math.floor(Math.abs(amountMinor) / 100);
  const cents = Math.abs(amountMinor) % 100;
  const cw = CURRENCY_WORDS[currency] ?? { fr: [currency, currency], en: [currency, currency], cents: { fr: "centimes", en: "cents" } };
  const toWords = locale === "fr" ? numberToFrench : numberToEnglish;
  const unit = cw[locale][whole > 1 ? 1 : 0];
  let s = `${toWords(whole)} ${unit}`;
  if (cents) s += locale === "fr" ? ` et ${toWords(cents)} ${cw.cents.fr}` : ` and ${toWords(cents)} ${cw.cents.en}`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Invoices with what's been paid and credited against them — the shape every list, dashboard
// and alert reads, so "what's still owed" is computed one way everywhere. Credit notes issued
// against an invoice reduce its balance just like a payment does.
export async function loadInvoiceLedger(where: Prisma.InvoiceWhereInput = {}) {
  const now = new Date();
  const rows = await prisma.invoice.findMany({
    where,
    include: {
      payments: true,
      creditNotes: { where: { status: { in: ["issued", "paid"] } }, select: { totalTtcMinor: true } },
    },
    orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
  });
  return rows.map((inv) => {
    const paidMinor = sumPaid(inv.payments);
    const creditedMinor = inv.creditNotes.reduce((s, c) => s + c.totalTtcMinor, 0);
    // Purchase orders and delivery notes never carry a balance — the invoice made from them does.
    const balanceMinor =
      inv.status === "cancelled" || inv.status === "draft" || !isBillingKind(inv.kind) ? 0 : Math.max(0, inv.totalTtcMinor - paidMinor - creditedMinor);
    const status = displayStatus(inv, paidMinor + creditedMinor, now);
    return { ...inv, paidMinor, creditedMinor, balanceMinor, display: status };
  });
}
export type LedgerInvoice = Awaited<ReturnType<typeof loadInvoiceLedger>>[number];
