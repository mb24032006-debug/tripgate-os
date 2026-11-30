import Link from "next/link";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, txEnum } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { daysBetween, fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ContractsPage() {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const employees = await prisma.employee.findMany({ where: { status: "active" } });
  const now = new Date();
  // Fixed-term contracts first, soonest end at the top; open-ended ones after.
  const rows = employees.sort((a, b) => (a.contractEnd?.getTime() ?? Infinity) - (b.contractEnd?.getTime() ?? Infinity));
  const badge = (d: Date | null) => {
    if (!d) return null;
    const n = daysBetween(now, d);
    const tone = n < 0 || n <= 30 ? "danger" : n <= 60 ? "warn" : n <= 90 ? "int" : "";
    return <span className={`badge ${tone}`}>{n < 0 ? L("ended") : L("endsIn", { n })}</span>;
  };
  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modRh")}</div>
          <h1>{L("contractsTitle")}</h1>
          <p className="muted">{L("contractsSubtitle")}</p>
        </div>
      </div>
      <div className="panel">
        {rows.length === 0 ? (
          <div className="empty">{L("noEmployees")}</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{L("employee")}</th>
                  <th>{L("contractType")}</th>
                  <th>{L("hireDate")}</th>
                  <th>{L("trialEnd")}</th>
                  <th>{L("contractEnd")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id}>
                    <td style={{ fontWeight: 700 }}><Link className="link" href={`/rh/salaries/${e.id}`}>{e.lastName.toUpperCase()} {e.firstName}</Link></td>
                    <td>{txEnum(locale, "contract_", e.contractType)}</td>
                    <td className="muted">{fmtDate(e.hireDate, locale)}</td>
                    <td className="muted">{e.trialEnd ? <>{fmtDate(e.trialEnd, locale)} {e.trialEnd >= now && badge(e.trialEnd)}</> : "—"}</td>
                    <td>{e.contractEnd ? fmtDate(e.contractEnd, locale) : <span className="muted">{L("indefinite")}</span>}</td>
                    <td>{badge(e.contractEnd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
