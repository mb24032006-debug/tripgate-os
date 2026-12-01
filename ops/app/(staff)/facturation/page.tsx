import Link from "next/link";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, MONTHS_SHORT } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { BILLING_KINDS, loadInvoiceLedger } from "@/lib/invoicing";
import { fmtDate, money, moneyShort, pct } from "@/lib/format";
import { computeQuoteTotal } from "@/lib/money";
import BarChart from "../charts/BarChart";
import Ring from "../charts/Ring";
import { niceTicks } from "../charts/scale";
import { Icon } from "../ModuleIcons";

export const dynamic = "force-dynamic";

// Facturation dashboard — the same reading as Compliance Expert's: what was invoiced, what came in,
// what's still owed and what's late, then the trend and the names behind the numbers.
export default async function FacturationDashboard({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const { year: yearRaw } = await searchParams;
  const year = Number(yearRaw) || new Date().getFullYear();
  const from = new Date(year, 0, 1);
  const to = new Date(year + 1, 0, 1);

  const [ledger, credits, payments, drafts, sentQuotes, years] = await Promise.all([
    loadInvoiceLedger({ kind: "invoice", status: { in: ["issued", "paid"] }, issueDate: { gte: from, lt: to } }),
    prisma.invoice.aggregate({ where: { kind: "credit_note", status: { in: ["issued", "paid"] }, issueDate: { gte: from, lt: to } }, _sum: { totalTtcMinor: true } }),
    prisma.invoicePayment.findMany({ where: { paidAt: { gte: from, lt: to }, invoice: { kind: "invoice" } }, select: { paidAt: true, amountMinor: true } }),
    prisma.invoice.count({ where: { kind: "invoice", status: "draft" } }),
    prisma.quote.findMany({ where: { status: "sent", trip: { archivedAt: null } }, include: { lines: true } }),
    prisma.invoice.findMany({ where: { kind: { in: [...BILLING_KINDS] } }, select: { issueDate: true }, orderBy: { issueDate: "asc" }, take: 1 }),
  ]);

  const invoicedMinor = ledger.reduce((s, i) => s + i.totalTtcMinor, 0) - (credits._sum.totalTtcMinor ?? 0);
  const collectedMinor = payments.reduce((s, p) => s + p.amountMinor, 0);
  const open = ledger.filter((i) => i.balanceMinor > 0);
  const outstandingMinor = open.reduce((s, i) => s + i.balanceMinor, 0);
  const overdue = open.filter((i) => i.display === "overdue").sort((a, b) => (a.dueDate?.getTime() ?? 0) - (b.dueDate?.getTime() ?? 0));
  const overdueMinor = overdue.reduce((s, i) => s + i.balanceMinor, 0);
  const paidCount = ledger.filter((i) => i.display === "paid").length;
  const htMinor = ledger.reduce((s, i) => s + i.totalHtMinor, 0);
  const costMinor = ledger.reduce((s, i) => s + i.totalCostMinor, 0);
  const quotesValue = sentQuotes.reduce((s, q) => s + (computeQuoteTotal(q.lines, q.currency) ?? 0), 0);

  // Monthly series for the chart.
  const invoicedByMonth = Array(12).fill(0);
  const collectedByMonth = Array(12).fill(0);
  ledger.forEach((i) => (invoicedByMonth[i.issueDate.getMonth()] += i.totalTtcMinor));
  payments.forEach((p) => (collectedByMonth[p.paidAt.getMonth()] += p.amountMinor));
  const maxBar = Math.max(...invoicedByMonth, ...collectedByMonth);
  const ticks = niceTicks(maxBar / 100);

  // Top customers by invoiced amount.
  const byClient = new Map<string, { name: string; id: string; total: number }>();
  ledger.forEach((i) => {
    const c = byClient.get(i.customerId) ?? { name: i.clientName, id: i.customerId, total: 0 };
    c.total += i.totalTtcMinor;
    byClient.set(i.customerId, c);
  });
  const top = [...byClient.values()].sort((a, b) => b.total - a.total).slice(0, 5);
  const topMax = top[0]?.total ?? 1;

  const firstYear = years[0]?.issueDate.getFullYear() ?? year;
  const yearOptions = Array.from({ length: Math.max(1, new Date().getFullYear() - Math.min(firstYear, year) + 1) }, (_, i) => new Date().getFullYear() - i);

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modFacturation")}</div>
          <h1>{L("navDashboard")}</h1>
          <p className="muted">{L("invoicingSubtitle", { year })}</p>
        </div>
        <div className="actions">
          <form className="inline-form">
            <select name="year" defaultValue={year} aria-label={L("year")}>
              {yearOptions.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <button className="btn btn-sm" type="submit">OK</button>
          </form>
          <Link href="/facturation/factures/nouvelle" className="btn btn-gold">
            <Icon name="plus" size={15} /> {L("navNewInvoice")}
          </Link>
        </div>
      </div>

      <div className="kpi-grid">
        <Link href="/facturation/factures" className="kpi-card accent-blue">
          <div className="kc-label">{L("kpiInvoiced")}</div>
          <div className="kc-value">{money(invoicedMinor, "MAD", locale)}</div>
          <div className="kc-sub">{L("kpiInvoicedSub", { count: ledger.length })}</div>
        </Link>
        <Link href="/facturation/reglements" className="kpi-card accent-green">
          <div className="kc-label">{L("kpiCollected")}</div>
          <div className="kc-value">{money(collectedMinor, "MAD", locale)}</div>
          <div className="kc-sub">{L("kpiCollectedSub", { pct: pct(collectedMinor, invoicedMinor) })}</div>
        </Link>
        <Link href="/facturation/factures?status=open" className="kpi-card accent-rose">
          <div className="kc-label">{L("kpiOutstanding")}</div>
          <div className="kc-value">{money(outstandingMinor, "MAD", locale)}</div>
          <div className="kc-sub">{L("kpiOutstandingSub", { count: open.length })}</div>
        </Link>
        <Link href="/facturation/factures?status=overdue" className="kpi-card accent-red">
          <div className="kc-label">{L("kpiOverdue")}</div>
          <div className="kc-value">{money(overdueMinor, "MAD", locale)}</div>
          <div className="kc-sub">{L("kpiOverdueSub", { count: overdue.length })}</div>
        </Link>
        <Link href="/facturation/factures?status=draft" className="kpi-card accent-violet">
          <div className="kc-label">{L("kpiDrafts")}</div>
          <div className="kc-value">{drafts}</div>
          <div className="kc-sub">{L("kpiDraftsSub")}</div>
        </Link>
        <Link href="/quotes" className="kpi-card accent-teal">
          <div className="kc-label">{L("kpiOpenQuotes")}</div>
          <div className="kc-value">{money(quotesValue, "MAD", locale)}</div>
          <div className="kc-sub">{L("kpiOpenQuotesSub", { count: sentQuotes.length })}</div>
        </Link>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>{L("keyIndicators")}</h2>
        </div>
        <div className="panel-body ring-row">
          <div className="ring-item">
            <Ring value={pct(collectedMinor, invoicedMinor)} color="var(--color-green)" />
            <div>
              <div className="ri-title">{L("ringCollection")}</div>
              <div className="ri-sub">{moneyShort(collectedMinor, locale)} / {moneyShort(invoicedMinor, locale)}</div>
            </div>
          </div>
          <div className="ring-item">
            <Ring value={pct(paidCount, ledger.length)} color="var(--series-2)" />
            <div>
              <div className="ri-title">{L("ringPaidInvoices")}</div>
              <div className="ri-sub">{L("ofCount", { a: paidCount, b: ledger.length })}</div>
            </div>
          </div>
          <div className="ring-item">
            <Ring value={open.length ? pct(open.length - overdue.length, open.length) : 100} color="var(--series-1)" />
            <div>
              <div className="ri-title">{L("ringOnTime")}</div>
              <div className="ri-sub">{L("kpiOverdueSub", { count: overdue.length })}</div>
            </div>
          </div>
          <div className="ring-item">
            <Ring value={pct(htMinor - costMinor, htMinor)} color="var(--color-accent-gold)" />
            <div>
              <div className="ri-title">{L("ringMargin")}</div>
              <div className="ri-sub">{money(htMinor - costMinor, "MAD", locale, 0)}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>{L("invoicedVsCollected")}</h2>
          <span className="muted" style={{ fontSize: "0.76rem" }}>MAD · {year}</span>
        </div>
        <div className="panel-body">
          <BarChart
            labels={MONTHS_SHORT[locale]}
            series={[
              { name: L("kpiInvoiced"), values: invoicedByMonth.map((v) => v / 100), display: invoicedByMonth.map((v) => money(v, "MAD", locale, 0)), color: "var(--series-1)" },
              { name: L("kpiCollected"), values: collectedByMonth.map((v) => v / 100), display: collectedByMonth.map((v) => money(v, "MAD", locale, 0)), color: "var(--series-2)" },
            ]}
            yTicks={ticks.map((v) => ({ value: v, label: moneyShort(v * 100, locale) }))}
            tableLabel={L("seeAll")}
          />
        </div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-head">
            <h2>{L("overdueInvoices")}</h2>
            <Link className="link" href="/facturation/factures?status=overdue">{L("seeAll")} →</Link>
          </div>
          {overdue.length === 0 ? (
            <div className="empty">{L("allClear")}</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{L("colNumber")}</th>
                    <th>{L("colClient")}</th>
                    <th>{L("colDueDate")}</th>
                    <th className="num">{L("colBalance")}</th>
                  </tr>
                </thead>
                <tbody>
                  {overdue.slice(0, 8).map((i) => (
                    <tr key={i.id}>
                      <td><Link className="link" href={`/facturation/factures/${i.id}`}>{i.number}</Link></td>
                      <td>{i.clientName}</td>
                      <td><span className="badge danger">{fmtDate(i.dueDate, locale)}</span></td>
                      <td className="num">{money(i.balanceMinor, i.currency, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="panel">
          <div className="panel-head">
            <h2>{L("topClients")}</h2>
          </div>
          <div className="panel-body">
            {top.length === 0 ? (
              <div className="empty">{L("noInvoices")}</div>
            ) : (
              top.map((c) => (
                <div className="bar-row" key={c.id}>
                  <Link href={`/customers/${c.id}`} className="link" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</Link>
                  <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.max(3, (c.total / topMax) * 100)}%` }} /></div>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{money(c.total, "MAD", locale, 0)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
