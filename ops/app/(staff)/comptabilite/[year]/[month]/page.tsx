import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { BILLING_KINDS } from "@/lib/invoicing";
import { getLocale } from "@/lib/i18n";
import { tx, MONTHS } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { money, monthRange } from "@/lib/format";
import { FOLDERS } from "../../categories";
import { Icon } from "../../../ModuleIcons";

export const dynamic = "force-dynamic";

// One month's accounting file: the four figures an accountant asks for first, then one folder per
// kind of document.
export default async function AccountingMonth({ params }: { params: Promise<{ year: string; month: string }> }) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const { year: ys, month: ms } = await params;
  const year = Number(ys);
  const month = Number(ms);
  if (!year || month < 1 || month > 12) notFound();
  const { start, end } = monthRange(year, month - 1);

  const [invoices, entries] = await Promise.all([
    prisma.invoice.findMany({ where: { kind: { in: [...BILLING_KINDS] }, issueDate: { gte: start, lt: end }, status: { notIn: ["draft", "cancelled"] } }, select: { kind: true, totalTtcMinor: true, totalVatMinor: true } }),
    prisma.accountingEntry.findMany({ where: { date: { gte: start, lt: end } } }),
  ]);
  const sign = (k: string) => (k === "credit_note" ? -1 : 1);
  const salesTtc = invoices.reduce((s, i) => s + sign(i.kind) * i.totalTtcMinor, 0);
  const vatCollected = invoices.reduce((s, i) => s + sign(i.kind) * i.totalVatMinor, 0);
  const purchases = entries.filter((e) => e.category === "purchase");
  const purchasesTtc = purchases.reduce((s, e) => s + e.amountTtcMinor, 0);
  const vatDeductible = purchases.reduce((s, e) => s + e.vatMinor, 0);
  const bankNet = entries.filter((e) => e.category === "bank").reduce((s, e) => s + (e.direction === "in" ? 1 : -1) * e.amountTtcMinor, 0);
  const counts: Record<string, number> = { sales: invoices.length };
  entries.forEach((e) => (counts[e.category] = (counts[e.category] ?? 0) + 1));

  const prev = month === 1 ? `/comptabilite/${year - 1}/12` : `/comptabilite/${year}/${month - 1}`;
  const next = month === 12 ? `/comptabilite/${year + 1}/1` : `/comptabilite/${year}/${month + 1}`;
  const monthName = MONTHS[locale][month - 1];

  return (
    <div>
      <div className="crumbs">
        <Link href={`/comptabilite?year=${year}`}>{L("accountingTitle", { year })}</Link> › {monthName} {year}
      </div>
      <div className="page-head">
        <div>
          <h1>{L("monthTitle", { month: monthName, year })}</h1>
          <p className="muted">{L("monthSubtitle")}</p>
        </div>
        <div className="actions">
          <Link className="btn btn-sm" href={prev}>{L("prevMonth")}</Link>
          <Link className="btn btn-sm" href={next}>{L("nextMonth")}</Link>
          <Link className="btn btn-sm" href={`/comptabilite?year=${year}`}><Icon name="calendar" size={14} /> {L("allMonths")}</Link>
        </div>
      </div>
      <div className="kpi-grid">
        <div className="kpi-card accent-green">
          <div className="kc-label">{L("kpiSalesTtc")}</div>
          <div className="kc-value">{money(salesTtc, "MAD", locale)}</div>
        </div>
        <div className="kpi-card accent-orange">
          <div className="kc-label">{L("kpiPurchasesTtc")}</div>
          <div className="kc-value">{money(purchasesTtc, "MAD", locale)}</div>
        </div>
        <div className="kpi-card accent-teal">
          <div className="kc-label">{L("kpiBankNet")}</div>
          <div className="kc-value">{money(bankNet, "MAD", locale)}</div>
        </div>
        <div className="kpi-card accent-red">
          <div className="kc-label">{L("kpiVatDue")}</div>
          <div className="kc-value">{money(vatCollected - vatDeductible, "MAD", locale)}</div>
          <div className="kc-sub">{L("kpiVatDueSub", { a: money(vatCollected, "MAD", locale, 0), b: money(vatDeductible, "MAD", locale, 0) })}</div>
        </div>
      </div>
      <div className="folder-grid">
        {FOLDERS.map((f) => (
          <Link key={f.key} href={`/comptabilite/${year}/${month}/${f.key}`} className="folder-card" style={{ ["--accent" as string]: f.accent }}>
            <div className="fc-title"><Icon name={f.icon} size={18} />{L(`cat_${f.key}`)}</div>
            <div className="fc-desc">{L(`cat_${f.key}Desc`)}</div>
            <div className="fc-chips">
              <span className="chip">{f.key === "sales" ? L("chipSales", { n: counts.sales ?? 0 }) : L("chipEntries", { n: counts[f.key] ?? 0 })}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
