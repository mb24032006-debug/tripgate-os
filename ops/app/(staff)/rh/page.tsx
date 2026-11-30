import Link from "next/link";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, txEnum } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { daysBetween, fmtDate, money, startOfDay } from "@/lib/format";
import { Icon } from "../ModuleIcons";

export const dynamic = "force-dynamic";

function Bars({ rows, empty }: { rows: { label: string; value: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <div className="empty">{empty}</div>;
  return (
    <>
      {rows.map((r) => (
        <div className="bar-row" key={r.label}>
          <span>{r.label}</span>
          <div className="bar-track"><div className="bar-fill" style={{ width: `${r.value ? Math.max(4, (r.value / max) * 100) : 0}%` }} /></div>
          <strong style={{ fontVariantNumeric: "tabular-nums" }}>{r.value}</strong>
        </div>
      ))}
    </>
  );
}

export default async function HrDashboard() {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const today = startOfDay(new Date());
  const in90 = new Date(today.getTime() + 90 * 86_400_000);

  const [employees, pending, absent] = await Promise.all([
    prisma.employee.findMany({ where: { status: "active" }, orderBy: { lastName: "asc" } }),
    prisma.leaveRequest.count({ where: { status: "pending" } }),
    prisma.leaveRequest.findMany({ where: { status: "approved", startDate: { lte: new Date(today.getTime() + 86_399_000) }, endDate: { gte: today } }, include: { employee: true } }),
  ]);

  const alerts = employees
    .flatMap((e) => [
      e.contractEnd && e.contractEnd <= in90 ? { e, kind: "contractEnd" as const, date: e.contractEnd } : null,
      e.trialEnd && e.trialEnd >= today && e.trialEnd <= in90 ? { e, kind: "trialEnd" as const, date: e.trialEnd } : null,
    ])
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const count = (key: (e: (typeof employees)[number]) => string) => {
    const m = new Map<string, number>();
    employees.forEach((e) => m.set(key(e), (m.get(key(e)) ?? 0) + 1));
    return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  };
  const byDept = count((e) => e.department ?? "—");
  const byContract = count((e) => txEnum(locale, "contract_", e.contractType));
  const buckets = [
    { label: L("lessThanYear"), max: 1 },
    { label: "1–2", max: 2 },
    { label: "2–5", max: 5 },
    { label: "5–10", max: 10 },
    { label: "10+", max: Infinity },
  ];
  const seniority = buckets.map((b, i) => ({
    label: b.label,
    value: employees.filter((e) => {
      const y = daysBetween(e.hireDate, today) / 365.25;
      return y < b.max && y >= (i === 0 ? -Infinity : buckets[i - 1].max);
    }).length,
  }));
  const payroll = employees.reduce((s, e) => s + e.baseSalaryMinor, 0);

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modRh")}</div>
          <h1>{L("hrTitle")}</h1>
          <p className="muted">{L("hrSubtitle")}</p>
        </div>
        <div className="actions">
          <Link className="btn btn-gold" href="/rh/salaries/nouveau"><Icon name="plus" size={15} /> {L("navNewEmployee")}</Link>
        </div>
      </div>
      <div className="kpi-grid">
        <Link href="/rh/salaries" className="kpi-card accent-blue">
          <div className="kc-label">{L("kpiHeadcount")}</div>
          <div className="kc-value">{employees.length}</div>
          <div className="kc-sub">{L("kpiHeadcountSub", { n: byDept.length })}</div>
        </Link>
        <div className="kpi-card accent-gold">
          <div className="kc-label">{L("kpiPayroll")}</div>
          <div className="kc-value">{money(payroll, "MAD", locale)}</div>
          <div className="kc-sub">{L("kpiPayrollSub")}</div>
        </div>
        <Link href="/rh/conges" className="kpi-card accent-orange">
          <div className="kc-label">{L("kpiPendingLeave")}</div>
          <div className="kc-value">{pending}</div>
        </Link>
        <div className="kpi-card accent-violet">
          <div className="kc-label">{L("kpiAbsentToday")}</div>
          <div className="kc-value">{absent.length}</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-head"><h2>{L("contractAlerts")}</h2></div>
          {alerts.length === 0 ? (
            <div className="empty">{L("noContractAlerts")}</div>
          ) : (
            <table>
              <tbody>
                {alerts.map(({ e, kind, date }) => {
                  const d = daysBetween(today, date);
                  const tone = d < 0 ? "danger" : d <= 30 ? "danger" : d <= 60 ? "warn" : "int";
                  return (
                    <tr key={e.id + kind}>
                      <td><Link className="link" href={`/rh/salaries/${e.id}`}>{e.firstName} {e.lastName}</Link></td>
                      <td className="muted">{L(kind)} · {txEnum(locale, "contract_", e.contractType)}</td>
                      <td>{fmtDate(date, locale)}</td>
                      <td><span className={`badge ${tone}`}>{d < 0 ? L("ended") : L("endsIn", { n: d })}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className="panel">
          <div className="panel-head"><h2>{L("absentToday")}</h2></div>
          {absent.length === 0 ? (
            <div className="empty">{L("nobodyAbsent")}</div>
          ) : (
            <table>
              <tbody>
                {absent.map((a) => (
                  <tr key={a.id}>
                    <td>{a.employee.firstName} {a.employee.lastName}</td>
                    <td className="muted">{txEnum(locale, "leave_", a.type)}</td>
                    <td>{fmtDate(a.startDate, locale)} → {fmtDate(a.endDate, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="grid-3">
        <div className="panel">
          <div className="panel-head"><h3>{L("headcountByDept")}</h3></div>
          <div className="panel-body"><Bars rows={byDept} empty={L("noEmployees")} /></div>
        </div>
        <div className="panel">
          <div className="panel-head"><h3>{L("byContractType")}</h3></div>
          <div className="panel-body"><Bars rows={byContract} empty={L("noEmployees")} /></div>
        </div>
        <div className="panel">
          <div className="panel-head"><h3>{L("seniority")}</h3></div>
          <div className="panel-body"><Bars rows={employees.length ? seniority : []} empty={L("noEmployees")} /></div>
        </div>
      </div>
    </div>
  );
}
