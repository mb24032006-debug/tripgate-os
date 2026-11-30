import Link from "next/link";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, MONTHS, MONTHS_SHORT } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { money, moneyShort, periodOf } from "@/lib/format";
import BarChart from "../charts/BarChart";
import { niceTicks } from "../charts/scale";

export const dynamic = "force-dynamic";

export default async function PayrollDashboard() {
  await requireStaffPage("administrator");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const now = new Date();
  const period = periodOf(now);
  // The last 12 months, oldest first.
  const periods = Array.from({ length: 12 }, (_, i) => periodOf(new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)));
  const slips = await prisma.payslip.findMany({ where: { period: { in: periods } } });
  const current = slips.filter((s) => s.period === period);
  const sum = (arr: typeof slips, k: "grossMinor" | "netPayMinor" | "employerCostMinor") => arr.reduce((s, x) => s + x[k], 0);
  const grossByPeriod = periods.map((p) => sum(slips.filter((s) => s.period === p), "grossMinor"));
  const ticks = niceTicks(Math.max(...grossByPeriod) / 100);
  const [y, mo] = period.split("-").map(Number);

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modPaie")}</div>
          <h1>{L("payrollTitle")}</h1>
          <p className="muted">{L("payrollSubtitle", { period: `${MONTHS[locale][mo - 1]} ${y}` })}</p>
        </div>
        <div className="actions">
          <Link className="btn btn-gold" href={`/paie/bulletins?period=${period}`}>{L("navPayslips")} →</Link>
        </div>
      </div>
      <div className="kpi-grid">
        <div className="kpi-card accent-gold">
          <div className="kc-label">{L("kpiGrossPayroll")}</div>
          <div className="kc-value">{money(sum(current, "grossMinor"), "MAD", locale)}</div>
        </div>
        <div className="kpi-card accent-green">
          <div className="kc-label">{L("kpiNetPaid")}</div>
          <div className="kc-value">{money(sum(current, "netPayMinor"), "MAD", locale)}</div>
        </div>
        <div className="kpi-card accent-red">
          <div className="kc-label">{L("kpiEmployerCost")}</div>
          <div className="kc-value">{money(sum(current, "employerCostMinor"), "MAD", locale)}</div>
        </div>
        <Link href={`/paie/bulletins?period=${period}`} className="kpi-card accent-blue">
          <div className="kc-label">{L("kpiPayslips")}</div>
          <div className="kc-value">{current.length}</div>
          <div className="kc-sub">{L("kpiPayslipsSub", { done: current.filter((s) => s.status !== "draft").length, total: current.length })}</div>
        </Link>
      </div>
      <div className="panel">
        <div className="panel-head"><h2>{L("payrollEvolution")}</h2><span className="muted" style={{ fontSize: "0.76rem" }}>{L("kpiGrossPayroll")} · MAD</span></div>
        <div className="panel-body">
          <BarChart
            labels={periods.map((p) => MONTHS_SHORT[locale][Number(p.slice(5)) - 1])}
            series={[{ name: L("kpiGrossPayroll"), values: grossByPeriod.map((v) => v / 100), display: grossByPeriod.map((v) => money(v, "MAD", locale, 0)), color: "var(--series-1)" }]}
            yTicks={ticks.map((v) => ({ value: v, label: moneyShort(v * 100, locale) }))}
            tableLabel={L("seeAll")}
          />
        </div>
      </div>
      <p className="muted" style={{ fontSize: "0.76rem" }}>{L("payrollDisclaimer")}</p>
    </div>
  );
}
