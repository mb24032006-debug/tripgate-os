import Link from "next/link";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, txEnum } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { daysBetween, fmtDate, money } from "@/lib/format";
import { Icon } from "../../ModuleIcons";

export const dynamic = "force-dynamic";

export default async function EmployeesPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const { q = "", status = "active" } = await searchParams;
  const employees = await prisma.employee.findMany({
    where: {
      ...(status === "all" ? {} : { status }),
      ...(q ? { OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { jobTitle: { contains: q, mode: "insensitive" } }, { matricule: { contains: q, mode: "insensitive" } }] } : {}),
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
  const now = new Date();
  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modRh")}</div>
          <h1>{L("employeesTitle")}</h1>
          <p className="muted">{L("employeesSubtitle")}</p>
        </div>
        <div className="actions">
          <form className="inline-form">
            <input type="hidden" name="status" value={status} />
            <input type="text" name="q" defaultValue={q} placeholder={`${L("lastName")}, ${L("jobTitle")}…`} />
          </form>
          <Link className="btn btn-gold" href="/rh/salaries/nouveau"><Icon name="plus" size={15} /> {L("navNewEmployee")}</Link>
        </div>
      </div>
      <div className="tabs">
        {[["active", "empStatus_active"], ["left", "empStatus_left"], ["all", "all"]].map(([k, label]) => (
          <Link key={k} href={`/rh/salaries?status=${k}`} className={`tab${status === k ? " on" : ""}`}>{L(label as Parameters<typeof tx>[1])}</Link>
        ))}
      </div>
      <div className="panel">
        {employees.length === 0 ? (
          <div className="empty">{L("noEmployees")}</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{L("employee")}</th>
                  <th>{L("jobTitle")}</th>
                  <th>{L("department")}</th>
                  <th>{L("contractType")}</th>
                  <th>{L("hireDate")}</th>
                  <th>{L("seniority")}</th>
                  <th className="num">{L("baseSalary")}</th>
                  <th>{L("status")}</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((e) => {
                  const years = Math.floor(daysBetween(e.hireDate, now) / 365.25);
                  return (
                    <tr key={e.id}>
                      <td style={{ fontWeight: 700 }}>
                        <Link className="link" href={`/rh/salaries/${e.id}`}>{e.lastName.toUpperCase()} {e.firstName}</Link>
                        {e.matricule && <span className="muted" style={{ fontWeight: 400 }}> · {e.matricule}</span>}
                      </td>
                      <td>{e.jobTitle ?? "—"}</td>
                      <td className="muted">{e.department ?? "—"}</td>
                      <td>{txEnum(locale, "contract_", e.contractType)}</td>
                      <td className="muted">{fmtDate(e.hireDate, locale)}</td>
                      <td className="muted">{years < 1 ? L("lessThanYear") : L("yearsShort", { n: years })}</td>
                      <td className="num">{money(e.baseSalaryMinor, "MAD", locale)}</td>
                      <td><span className={`badge ${e.status === "active" ? "success" : ""}`}>{L(e.status === "active" ? "empStatus_active" : "empStatus_left")}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
