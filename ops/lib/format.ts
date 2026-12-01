import type { Locale } from "./i18n";

// Display helpers for the back-office modules — accounting screens need cents and the local
// grouping ("4 204 020,00 DH"), unlike lib/money.ts's whole-unit pipeline figures.

const CURRENCY_LABEL: Record<string, string> = { MAD: "DH" };

export function money(amountMinor: number | null | undefined, currency = "MAD", locale: Locale = "fr", decimals = 2): string {
  if (amountMinor == null) return "—";
  const n = (amountMinor / 100).toLocaleString(locale === "fr" ? "fr-FR" : "en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${n} ${CURRENCY_LABEL[currency] ?? currency}`;
}

// Sums kept per currency — a client billed in MAD and EUR shows "12 000,00 DH + 800,00 EUR",
// never one figure that silently adds dirhams to euros.
export function moneyByCurrency(rows: { currency: string; minor: number }[], locale: Locale = "fr"): string {
  const m = new Map<string, number>();
  for (const r of rows) if (r.minor) m.set(r.currency, (m.get(r.currency) ?? 0) + r.minor);
  if (m.size === 0) return "—";
  return [...m.entries()].map(([c, v]) => money(v, c, locale)).join(" + ");
}

// Short form for KPI tiles and chart axes: 1,2 M / 845 k.
export function moneyShort(amountMinor: number, locale: Locale = "fr"): string {
  const v = amountMinor / 100;
  const fmt = (x: number, d: number) => x.toLocaleString(locale === "fr" ? "fr-FR" : "en-US", { maximumFractionDigits: d });
  if (Math.abs(v) >= 1_000_000) return `${fmt(v / 1_000_000, 2)} M`;
  if (Math.abs(v) >= 1_000) return `${fmt(v / 1_000, 0)} k`;
  return fmt(v, 0);
}

// Accepts "1 234,50", "1234.50", "1,234.50" — whatever a French or English keyboard produces.
export function parseAmountToMinor(raw: FormDataEntryValue | null | undefined): number {
  let s = String(raw ?? "").trim().replace(/[\s  ]/g, "").replace(/(DH|MAD)$/i, "");
  if (!s) return 0;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

export function parseDate(raw: FormDataEntryValue | null | undefined): Date | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const d = new Date(`${s}T12:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function dateInput(d: Date | null | undefined): string {
  if (!d) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fmtDate(d: Date | null | undefined, locale: Locale = "fr"): string {
  if (!d) return "—";
  return d.toLocaleDateString(locale === "fr" ? "fr-FR" : "en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86_400_000);
}

export function pct(part: number, whole: number): number {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}

// Monday–Friday count between two dates, inclusive — what a leave request actually consumes.
export function workingDaysBetween(start: Date, end: Date): number {
  let n = 0;
  const d = startOfDay(start);
  const last = startOfDay(end);
  while (d <= last) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) n++;
    d.setDate(d.getDate() + 1);
  }
  return n;
}

export function periodOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function monthRange(year: number, month0: number): { start: Date; end: Date } {
  return { start: new Date(year, month0, 1), end: new Date(year, month0 + 1, 1) };
}

export function str(raw: FormDataEntryValue | null | undefined): string {
  return String(raw ?? "").trim();
}

export function optStr(raw: FormDataEntryValue | null | undefined): string | null {
  const s = str(raw);
  return s ? s : null;
}
