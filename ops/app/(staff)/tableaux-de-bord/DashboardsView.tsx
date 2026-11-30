import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getLocale, statusLabel } from "@/lib/i18n";
import { tx, MONTHS_SHORT } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { loadInvoiceLedger } from "@/lib/invoicing";
import { daysBetween, fmtDate, money, moneyShort, pct, startOfDay } from "@/lib/format";
import { TDB_TABS } from "@/lib/modules";
import BarChart from "../charts/BarChart";
import Ring from "../charts/Ring";
import { niceTicks } from "../charts/scale";
import { Icon } from "../ModuleIcons";
import PrintButton from "@/app/print/PrintButton";

type Bar = { label: string; value: number; display: string; href?: string };
function Bars({ rows, empty }: { rows: Bar[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0 || rows.every((r) => r.value === 0)) return <div className="empty">{empty}</div>;
  return (
    <>
      {rows.map((r) => (
        <div className="bar-row" key={r.label}>
          {r.href ? <Link className="link" href={r.href} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</Link> : <span>{r.label}</span>}
          <div className="bar-track"><div className="bar-fill" style={{ width: `${r.value ? Math.max(3, (r.value / max) * 100) : 0}%` }} /></div>
          <strong style={{ fontVariantNumeric: "tabular-nums", fontSize: "0.78rem" }}>{r.display}</strong>
        </div>
      ))}
    </>
  );
}

// Cross-module dashboards: every figure here is read from the modules themselves (Invoicing,
// Travel, HR, Payroll, Documents) — nothing is entered twice. Rendered by tableaux-de-bord/page.tsx
// (360° view) and tableaux-de-bord/[tab]/page.tsx (the other tabs).
export default async function DashboardsView({ slug, yRaw }: { slug: string; yRaw?: string }) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  if (!TDB_TABS.some((t) => t.slug === slug)) notFound();
  const now = new Date();
  const year = Number(yRaw) || now.getFullYear();
  const isCurrentYear = year === now.getFullYear();
  // "Same period" comparisons stop at today's date in both years.
  const cutoff = isCurrentYear ? now : new Date(year, 11, 31, 23, 59);
  const from = new Date(year, 0, 1);
  const prevFrom = new Date(year - 1, 0, 1);
  const prevCutoff = new Date(year - 1, cutoff.getMonth(), cutoff.getDate(), 23, 59);
  const today = startOfDay(now);

  const [ledgerAll, credits, payments, company, quotes, leads, employees, pendingLeave, docsAlert, trips, lastPayslips] = await Promise.all([
    loadInvoiceLedger({ kind: "invoice", status: { in: ["issued", "paid"] }, issueDate: { gte: prevFrom, lt: new Date(year + 1, 0, 1) } }),
    prisma.invoice.findMany({ where: { kind: "credit_note", status: { in: ["issued", "paid"] }, issueDate: { gte: prevFrom, lt: new Date(year + 1, 0, 1) } }, select: { issueDate: true, totalHtMinor: true, totalTtcMinor: true, totalCostMinor: true } }),
    prisma.invoicePayment.findMany({ where: { paidAt: { gte: from, lte: cutoff }, invoice: { kind: "invoice" } }, select: { amountMinor: true } }),
    prisma.companyProfile.findFirst(),
    prisma.quote.findMany({ where: { createdAt: { gte: from, lte: cutoff } }, select: { status: true, sentAt: true } }),
    prisma.lead.findMany({ where: { receivedAt: { gte: from, lte: cutoff } }, select: { channel: true, qualificationStatus: true, receivedAt: true } }),
    prisma.employee.findMany({ where: { status: "active" }, select: { id: true, contractEnd: true, department: true, baseSalaryMinor: true } }),
    prisma.leaveRequest.count({ where: { status: "pending" } }),
    prisma.companyDocument.count({ where: { expiresAt: { lte: new Date(now.getTime() + 60 * 86_400_000) } } }),
    prisma.trip.findMany({ where: { createdAt: { gte: from, lte: cutoff } }, select: { id: true, ownerId: true, owner: { select: { name: true } }, lead: { select: { requestType: true } }, bookings: { select: { id: true } } } }),
    prisma.payslip.findMany({ orderBy: { period: "desc" }, take: 200, select: { period: true, employerCostMinor: true, grossMinor: true } }),
  ]);

  const inYear = ledgerAll.filter((i) => i.issueDate >= from && i.issueDate <= cutoff);
  const inPrev = ledgerAll.filter((i) => i.issueDate >= prevFrom && i.issueDate <= prevCutoff);
  const creditsYear = credits.filter((c) => c.issueDate >= from && c.issueDate <= cutoff);
  const creditsPrev = credits.filter((c) => c.issueDate >= prevFrom && c.issueDate <= prevCutoff);
  const sum = <T,>(arr: T[], f: (x: T) => number) => arr.reduce((s, x) => s + f(x), 0);
  const revenueHt = sum(inYear, (i) => i.totalHtMinor) - sum(creditsYear, (c) => c.totalHtMinor);
  const revenuePrev = sum(inPrev, (i) => i.totalHtMinor) - sum(creditsPrev, (c) => c.totalHtMinor);
  const costYear = sum(inYear, (i) => i.totalCostMinor) - sum(creditsYear, (c) => c.totalCostMinor);
  const marginYear = revenueHt - costYear;
  const invoicedTtc = sum(inYear, (i) => i.totalTtcMinor) - sum(creditsYear, (c) => c.totalTtcMinor);
  const collected = sum(payments, (p) => p.amountMinor);
  const openAll = ledgerAll.filter((i) => i.balanceMinor > 0);
  const outstanding = sum(openAll, (i) => i.balanceMinor);
  const overdue = openAll.filter((i) => i.display === "overdue");
  const overdueAmount = sum(overdue, (i) => i.balanceMinor);
  const target = company?.annualRevenueTargetMinor ?? null;
  // Pro-rata target for the period so far — "86 % of the target" means the same thing in March and December.
  const elapsed = isCurrentYear ? daysBetween(from, now) / (daysBetween(from, new Date(year, 11, 31)) || 1) : 1;
  const targetPct = target ? pct(revenueHt, Math.round(target * elapsed)) : null;
  const sent = quotes.filter((q) => q.sentAt || ["sent", "accepted", "rejected", "expired", "revised"].includes(q.status)).length;
  const won = quotes.filter((q) => q.status === "accepted").length;
  // DSO here = average days between invoice date and the date it was fully settled, over invoices paid this year.
  const paidInvoices = inYear.filter((i) => i.display === "paid" && i.payments.length);
  const dso = paidInvoices.length
    ? Math.round(sum(paidInvoices, (i) => daysBetween(i.issueDate, i.payments.reduce((d, p) => (p.paidAt > d ? p.paidAt : d), i.issueDate))) / paidInvoices.length)
    : null;
  const endingSoon = employees.filter((e) => e.contractEnd && e.contractEnd >= today && daysBetween(today, e.contractEnd) <= 30).length;
  const staleLeads = leads.filter((l) => l.qualificationStatus === "new" && daysBetween(l.receivedAt, now) > 7).length;

  // Monthly revenue, this year vs last.
  const byMonth = (rows: { issueDate: Date; totalHtMinor: number }[], y: number, credit: { issueDate: Date; totalHtMinor: number }[]) => {
    const out = Array(12).fill(0);
    rows.filter((r) => r.issueDate.getFullYear() === y).forEach((r) => (out[r.issueDate.getMonth()] += r.totalHtMinor));
    credit.filter((r) => r.issueDate.getFullYear() === y).forEach((r) => (out[r.issueDate.getMonth()] -= r.totalHtMinor));
    return out;
  };
  const cur = byMonth(ledgerAll, year, credits);
  const prev = byMonth(ledgerAll, year - 1, credits);
  const ticks = niceTicks(Math.max(...cur, ...prev) / 100);
  const revenueChart = (wide = true) => (
    <BarChart
      width={wide ? 960 : 620}
      labels={MONTHS_SHORT[locale]}
      series={[
        { name: String(year), values: cur.map((v) => v / 100), display: cur.map((v) => money(v, "MAD", locale, 0)), color: "var(--series-1)" },
        { name: String(year - 1), values: prev.map((v) => v / 100), display: prev.map((v) => money(v, "MAD", locale, 0)), color: "var(--series-2)" },
      ]}
      yTicks={ticks.map((v) => ({ value: v, label: moneyShort(v * 100, locale) }))}
      tableLabel={L("seeAll")}
    />
  );

  // Revenue by trip type (from the lead's classification on the linked trip).
  const typeOf = new Map<string, string>();
  const tripTypes = await prisma.trip.findMany({ where: { id: { in: inYear.map((i) => i.tripId).filter((x): x is string => Boolean(x)) } }, select: { id: true, lead: { select: { requestType: true } } } });
  tripTypes.forEach((t) => typeOf.set(t.id, t.lead?.requestType ?? ""));
  const byType = new Map<string, number>();
  inYear.forEach((i) => {
    const k = (i.tripId && typeOf.get(i.tripId)) || "";
    byType.set(k, (byType.get(k) ?? 0) + i.totalHtMinor);
  });
  const typeRows: Bar[] = [...byType.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k ? statusLabel(locale, k) : L("untyped"), value: v, display: money(v, "MAD", locale, 0) }));

  // Aged receivables.
  const aging = { current: 0, d30: 0, d60: 0, d90: 0, over: 0 };
  openAll.forEach((i) => {
    const late = i.dueDate ? daysBetween(i.dueDate, now) : -1;
    if (late <= 0) aging.current += i.balanceMinor;
    else if (late <= 30) aging.d30 += i.balanceMinor;
    else if (late <= 60) aging.d60 += i.balanceMinor;
    else if (late <= 90) aging.d90 += i.balanceMinor;
    else aging.over += i.balanceMinor;
  });
  const agingRows: Bar[] = [
    { label: L("aging_current"), value: aging.current, display: money(aging.current, "MAD", locale, 0) },
    { label: L("aging_0_30"), value: aging.d30, display: money(aging.d30, "MAD", locale, 0) },
    { label: L("aging_31_60"), value: aging.d60, display: money(aging.d60, "MAD", locale, 0) },
    { label: L("aging_61_90"), value: aging.d90, display: money(aging.d90, "MAD", locale, 0) },
    { label: L("aging_90"), value: aging.over, display: money(aging.over, "MAD", locale, 0) },
  ];

  // Top 5 customers.
  const clients = new Map<string, { name: string; v: number }>();
  inYear.forEach((i) => clients.set(i.customerId, { name: i.clientName, v: (clients.get(i.customerId)?.v ?? 0) + i.totalHtMinor }));
  const topRows: Bar[] = [...clients.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, 5).map(([id, c]) => ({ label: c.name, value: c.v, display: money(c.v, "MAD", locale, 0), href: `/customers/${id}` }));

  // Signals.
  const signals: { tone: "ok" | "warn" | "danger"; text: string; href: string }[] = [];
  if (targetPct != null) signals.push(targetPct < 90 ? { tone: "danger", text: L("sigTargetBehind", { pct: targetPct }), href: "/settings" } : { tone: "ok", text: L("sigTargetOk", { pct: targetPct }), href: "/tableaux-de-bord/ventes" });
  if (overdue.length) signals.push({ tone: "danger", text: L("sigOverdue", { n: overdue.length, amount: money(overdueAmount, "MAD", locale, 0) }), href: "/facturation/factures?status=overdue" });
  if (dso != null && dso > 60) signals.push({ tone: "warn", text: L("sigDso", { n: dso }), href: "/tableaux-de-bord/factures" });
  if (endingSoon) signals.push({ tone: "warn", text: L("sigContracts", { n: endingSoon }), href: "/rh/contrats" });
  if (pendingLeave) signals.push({ tone: "warn", text: L("sigLeave", { n: pendingLeave }), href: "/rh/conges" });
  if (docsAlert) signals.push({ tone: "warn", text: L("sigDocs", { n: docsAlert }), href: "/documents" });
  if (staleLeads) signals.push({ tone: "warn", text: L("sigLeads", { n: staleLeads }), href: "/leads" });

  const signalsPanel = (
    <div className="panel">
      <div className="panel-head"><h3>🚦 {L("signals")}</h3></div>
      <div className="panel-body alert-list">
        {signals.length === 0 ? (
          <div className="alert-item"><span className="dot" />{L("allClear")}</div>
        ) : (
          signals.map((s) => (
            <Link key={s.text} href={s.href} className={`alert-item ${s.tone === "ok" ? "" : s.tone}`}><span className="dot" />{s.text}</Link>
          ))
        )}
      </div>
    </div>
  );

  const vsPrev = revenuePrev ? Math.round(((revenueHt - revenuePrev) / revenuePrev) * 100) : null;
  const kpiRevenue = (
    <div className="kpi-card accent-red">
      <div className="kc-label">{L("kpiRevenueHt")}</div>
      <div className="kc-value">{money(revenueHt, "MAD", locale, 0)}</div>
      <div className="kc-sub">{vsPrev == null ? "—" : L("kpiRevenueVsLastYear", { pct: `${vsPrev >= 0 ? "▲ +" : "▼ "}${vsPrev} %`, year: year - 1 })}</div>
    </div>
  );
  const kpiTarget = (
    <Link href="/settings" className="kpi-card accent-blue">
      <div className="kc-label">{L("kpiTarget")}</div>
      <div className="kc-value">{targetPct != null ? `${targetPct} %` : "—"}</div>
      <div className="kc-sub">{target ? L("kpiTargetSub", { target: money(target, "MAD", locale, 0) }) : L("kpiTargetNone")}</div>
    </Link>
  );
  const kpiCollected = (
    <div className="kpi-card accent-green">
      <div className="kc-label">{L("kpiCollected")}</div>
      <div className="kc-value">{money(collected, "MAD", locale, 0)}</div>
      <div className="kc-sub">{L("kpiCollectedSub", { pct: pct(collected, invoicedTtc) })}</div>
    </div>
  );
  const kpiOutstanding = (
    <Link href="/facturation/factures?status=open" className="kpi-card accent-orange">
      <div className="kc-label">{L("kpiOutstanding")}</div>
      <div className="kc-value">{money(outstanding, "MAD", locale, 0)}</div>
      <div className="kc-sub">{L("kpiOverdueSub", { count: overdue.length })} · {money(overdueAmount, "MAD", locale, 0)}</div>
    </Link>
  );
  const kpiMargin = (
    <div className="kpi-card accent-violet">
      <div className="kc-label">{L("kpiGrossMargin")}</div>
      <div className="kc-value">{money(marginYear, "MAD", locale, 0)}</div>
      <div className="kc-sub">{L("kpiGrossMarginSub", { pct: pct(marginYear, revenueHt) })}</div>
    </div>
  );
  const kpiConversion = (
    <Link href="/quotes" className="kpi-card accent-teal">
      <div className="kc-label">{L("kpiQuoteConversion")}</div>
      <div className="kc-value">{pct(won, sent)} %</div>
      <div className="kc-sub">{L("kpiQuoteConversionSub", { won, sent })}</div>
    </Link>
  );
  const kpiDso = (
    <div className="kpi-card accent-rose">
      <div className="kc-label">{L("kpiDso")}</div>
      <div className="kc-value">{dso != null ? `${dso} j` : "—"}</div>
      <div className="kc-sub">{L("kpiDsoSub")}</div>
    </div>
  );
  const kpiHeadcount = (
    <Link href="/rh" className="kpi-card accent-gold">
      <div className="kc-label">{L("kpiHeadcount")}</div>
      <div className="kc-value">{employees.length}</div>
      <div className="kc-sub">{L("kpiPendingLeave")} : {pendingLeave}</div>
    </Link>
  );

  let body: React.ReactNode = null;
  if (slug === "") {
    body = (
      <>
        <div className="kpi-grid">{kpiRevenue}{kpiTarget}{kpiCollected}{kpiOutstanding}{kpiMargin}{kpiConversion}{kpiDso}{kpiHeadcount}</div>
        <div className="editor-split" style={{ gridTemplateColumns: "minmax(0, 1.6fr) minmax(0, 1fr)" }}>
          <div className="panel">
            <div className="panel-head"><h2>📈 {L("revenueByMonth", { y1: year, y2: year - 1 })}</h2></div>
            <div className="panel-body">{revenueChart(false)}</div>
          </div>
          {signalsPanel}
        </div>
        <div className="grid-3">
          <div className="panel">
            <div className="panel-head"><h3>🎯 {L("annualTarget", { year })}</h3></div>
            <div className="panel-body" style={{ display: "flex", gap: 16, alignItems: "center" }}>
              <Ring value={target ? pct(revenueHt, target) : 0} size={92} />
              <div style={{ fontSize: "0.84rem" }}>
                <div><strong>{money(revenueHt, "MAD", locale, 0)}</strong></div>
                <div className="muted">{target ? `/ ${money(target, "MAD", locale, 0)}` : L("kpiTargetNone")}</div>
              </div>
            </div>
          </div>
          <div className="panel">
            <div className="panel-head"><h3>🧩 {L("revenueByType")}</h3></div>
            <div className="panel-body"><Bars rows={typeRows} empty={L("noInvoices")} /></div>
          </div>
          <div className="panel">
            <div className="panel-head"><h3>⏳ {L("agedReceivables")}</h3></div>
            <div className="panel-body"><Bars rows={agingRows} empty={L("allClear")} /></div>
          </div>
        </div>
        <div className="grid-2">
          <div className="panel">
            <div className="panel-head"><h3>🏅 {L("top5Clients")}</h3></div>
            <div className="panel-body"><Bars rows={topRows} empty={L("noInvoices")} /></div>
          </div>
          <div className="panel">
            <div className="panel-head"><h3>⚡ {L("quickAccess")}</h3></div>
            <div className="panel-body" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link className="btn" href="/facturation/factures/nouvelle"><Icon name="plus" size={14} /> {L("navNewInvoice")}</Link>
              <Link className="btn" href="/trips"><Icon name="plane" size={14} /> {L("navTrips")}</Link>
              <Link className="btn" href="/leads"><Icon name="inbox" size={14} /> {L("navLeads")}</Link>
              <Link className="btn" href="/rh/conges"><Icon name="calendar" size={14} /> {L("navLeaveRequests")}</Link>
              <Link className="btn" href="/documents"><Icon name="folder" size={14} /> {L("modDocuments")}</Link>
            </div>
          </div>
        </div>
      </>
    );
  } else if (slug === "ventes") {
    const qStatus = ["draft", "sent", "accepted", "rejected", "expired"].map((s) => ({ label: statusLabel(locale, s), value: quotes.filter((q) => q.status === s).length }));
    body = (
      <>
        <div className="kpi-grid">{kpiRevenue}{kpiTarget}{kpiMargin}{kpiConversion}</div>
        <div className="panel"><div className="panel-head"><h2>📈 {L("revenueByMonth", { y1: year, y2: year - 1 })}</h2></div><div className="panel-body">{revenueChart()}</div></div>
        <div className="grid-3">
          <div className="panel"><div className="panel-head"><h3>{L("revenueByType")}</h3></div><div className="panel-body"><Bars rows={typeRows} empty={L("noInvoices")} /></div></div>
          <div className="panel"><div className="panel-head"><h3>{L("top5Clients")}</h3></div><div className="panel-body"><Bars rows={topRows} empty={L("noInvoices")} /></div></div>
          <div className="panel"><div className="panel-head"><h3>{L("quotePipeline")}</h3></div><div className="panel-body"><Bars rows={qStatus.map((q) => ({ ...q, display: String(q.value) }))} empty={L("noInvoices")} /></div></div>
        </div>
      </>
    );
  } else if (slug === "factures") {
    body = (
      <>
        <div className="kpi-grid">{kpiCollected}{kpiOutstanding}{kpiDso}</div>
        <div className="grid-2">
          <div className="panel"><div className="panel-head"><h3>{L("agedReceivables")}</h3></div><div className="panel-body"><Bars rows={agingRows} empty={L("allClear")} /></div></div>
          <div className="panel">
            <div className="panel-head"><h3>{L("overdueInvoices")}</h3><Link className="link" href="/facturation/factures?status=overdue">{L("seeAll")} →</Link></div>
            {overdue.length === 0 ? <div className="empty">{L("allClear")}</div> : (
              <table>
                <tbody>
                  {overdue.slice(0, 10).map((i) => (
                    <tr key={i.id}>
                      <td><Link className="link" href={`/facturation/factures/${i.id}`}>{i.number}</Link></td>
                      <td>{i.clientName}</td>
                      <td><span className="badge danger">{fmtDate(i.dueDate, locale)}</span></td>
                      <td className="num">{money(i.balanceMinor, i.currency, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </>
    );
  } else if (slug === "performances") {
    const agents = new Map<string, { name: string; trips: number; won: number }>();
    trips.forEach((t) => {
      const k = t.ownerId ?? "—";
      const a = agents.get(k) ?? { name: t.owner?.name ?? "—", trips: 0, won: 0 };
      a.trips++;
      if (t.bookings.length) a.won++;
      agents.set(k, a);
    });
    const revenueByTrip = new Map<string, number>();
    inYear.forEach((i) => i.tripId && revenueByTrip.set(i.tripId, (revenueByTrip.get(i.tripId) ?? 0) + i.totalHtMinor));
    const agentRevenue = new Map<string, number>();
    trips.forEach((t) => agentRevenue.set(t.ownerId ?? "—", (agentRevenue.get(t.ownerId ?? "—") ?? 0) + (revenueByTrip.get(t.id) ?? 0)));
    const channels = new Map<string, number>();
    leads.forEach((l) => channels.set(l.channel, (channels.get(l.channel) ?? 0) + 1));
    body = (
      <>
        <div className="kpi-grid">
          {kpiConversion}
          <div className="kpi-card accent-blue"><div className="kc-label">{L("kpiNewLeads")}</div><div className="kc-value">{leads.length}</div></div>
          <div className="kpi-card accent-gold"><div className="kc-label">{L("colTrips")}</div><div className="kc-value">{trips.length}</div></div>
        </div>
        <div className="grid-2">
          <div className="panel">
            <div className="panel-head"><h3>{L("agentPerformance")}</h3></div>
            {agents.size === 0 ? <div className="empty">—</div> : (
              <table>
                <thead><tr><th>{L("colAgent")}</th><th className="num">{L("colTrips")}</th><th className="num">{L("colWon")}</th><th className="num">{L("colRevenue")}</th></tr></thead>
                <tbody>
                  {[...agents.entries()].sort((a, b) => b[1].trips - a[1].trips).map(([k, a]) => (
                    <tr key={k}><td>{a.name}</td><td className="num">{a.trips}</td><td className="num">{a.won}</td><td className="num">{money(agentRevenue.get(k) ?? 0, "MAD", locale, 0)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="panel">
            <div className="panel-head"><h3>{L("leadsByChannel")}</h3></div>
            <div className="panel-body"><Bars rows={[...channels.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => ({ label: statusLabel(locale, c), value: n, display: String(n) }))} empty="—" /></div>
          </div>
        </div>
      </>
    );
  } else if (slug === "rh") {
    const lastPeriod = lastPayslips[0]?.period;
    const lastCost = lastPayslips.filter((p) => p.period === lastPeriod).reduce((s, p) => s + p.employerCostMinor, 0);
    const depts = new Map<string, number>();
    employees.forEach((e) => depts.set(e.department ?? "—", (depts.get(e.department ?? "—") ?? 0) + 1));
    body = (
      <>
        <div className="kpi-grid">
          {kpiHeadcount}
          <div className="kpi-card accent-red"><div className="kc-label">{L("kpiEmployerCost")}</div><div className="kc-value">{lastPeriod ? money(lastCost, "MAD", locale, 0) : "—"}</div><div className="kc-sub">{lastPeriod ?? ""}</div></div>
          <div className="kpi-card accent-blue"><div className="kc-label">{L("kpiPayroll")}</div><div className="kc-value">{money(sum(employees, (e) => e.baseSalaryMinor), "MAD", locale, 0)}</div><div className="kc-sub">{L("kpiPayrollSub")}</div></div>
          <Link href="/rh/contrats" className="kpi-card accent-orange"><div className="kc-label">{L("navContracts")}</div><div className="kc-value">{endingSoon}</div><div className="kc-sub">{L("sigContracts", { n: endingSoon })}</div></Link>
        </div>
        <div className="grid-2">
          <div className="panel"><div className="panel-head"><h3>{L("headcountByDept")}</h3></div><div className="panel-body"><Bars rows={[...depts.entries()].map(([d, n]) => ({ label: d, value: n, display: String(n) }))} empty={L("noEmployees")} /></div></div>
          {signalsPanel}
        </div>
      </>
    );
  }

  const tabTitle = TDB_TABS.find((t) => t.slug === slug)!;
  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modTdb")}</div>
          <h1>{L(tabTitle.key)}</h1>
          <p className="muted">{L("tdbSubtitle", { date: fmtDate(cutoff, locale) })}</p>
        </div>
        <form className="actions inline-form">
          <select name="year" defaultValue={year} aria-label={L("year")}>
            {[now.getFullYear(), now.getFullYear() - 1, now.getFullYear() - 2].map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <button className="btn btn-sm" type="submit">OK</button>
          <PrintButton label={L("print")} className="btn btn-sm" />
        </form>
      </div>
      <div className="tabs">
        {TDB_TABS.map((t) => (
          <Link key={t.slug} href={`/tableaux-de-bord${t.slug ? `/${t.slug}` : ""}${yRaw ? `?year=${year}` : ""}`} className={`tab${t.slug === slug ? " on" : ""}`}>
            {L(t.key)}
          </Link>
        ))}
      </div>
      {body}
    </div>
  );
}
