import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, txEnum } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { roleAtLeast } from "@/lib/auth";
import { dateInput, fmtDate, money } from "@/lib/format";
import { setEmployeeStatus, updateEmployee } from "../../actions";
import EmployeeForm from "../../EmployeeForm";
import SubmitButton from "../../../SubmitButton";

export const dynamic = "force-dynamic";

export default async function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const { id } = await params;
  const [e, depts] = await Promise.all([
    prisma.employee.findUnique({
      where: { id },
      include: { leaveRequests: { orderBy: { startDate: "desc" } }, payslips: { orderBy: { period: "desc" }, take: 12 } },
    }),
    prisma.employee.findMany({ where: { department: { not: null } }, distinct: ["department"], select: { department: true } }),
  ]);
  if (!e) notFound();

  // Statutory paid leave accrues at 1.5 working days per month of service — counted here for the
  // current calendar year from the later of 1 January and the hire date.
  const now = new Date();
  const year = now.getFullYear();
  const from = e.hireDate > new Date(year, 0, 1) ? e.hireDate : new Date(year, 0, 1);
  const months = Math.max(0, (now.getFullYear() - from.getFullYear()) * 12 + (now.getMonth() - from.getMonth()) + (now.getDate() >= from.getDate() ? 0 : -1));
  const accrued = months * 1.5;
  const taken = e.leaveRequests
    .filter((l) => l.type === "paid" && l.status === "approved" && l.startDate.getFullYear() === year)
    .reduce((s, l) => s + l.days, 0);

  return (
    <div>
      <div className="crumbs"><Link href="/rh/salaries">{L("employeesTitle")}</Link> › {e.firstName} {e.lastName}</div>
      <div className="page-head">
        <div>
          <h1>{e.firstName} {e.lastName}</h1>
          <p className="muted">
            {[e.jobTitle, e.department, txEnum(locale, "contract_", e.contractType)].filter(Boolean).join(" · ")} ·{" "}
            <span className={`badge ${e.status === "active" ? "success" : ""}`}>{L(e.status === "active" ? "empStatus_active" : "empStatus_left")}</span>
          </p>
        </div>
        <div className="actions">
          <form action={setEmployeeStatus} className="inline-form">
            <input type="hidden" name="employeeId" value={e.id} />
            {e.status === "active" ? (
              <>
                <input type="hidden" name="status" value="left" />
                <input type="date" name="leftAt" defaultValue={dateInput(now)} aria-label={L("leftAt")} />
                <SubmitButton className="btn" pendingLabel={L("saving")}>{L("markLeft")}</SubmitButton>
              </>
            ) : (
              <>
                <input type="hidden" name="status" value="active" />
                <SubmitButton className="btn" pendingLabel={L("saving")}>{L("empStatus_active")}</SubmitButton>
              </>
            )}
          </form>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card accent-blue">
          <div className="kc-label">{L("leaveAccrued")}</div>
          <div className="kc-value">{accrued.toLocaleString(locale === "fr" ? "fr-FR" : "en-US")} {L("days")}</div>
          <div className="kc-sub">{L("leaveBalance", { year })}</div>
        </div>
        <div className="kpi-card accent-orange">
          <div className="kc-label">{L("leaveTaken")}</div>
          <div className="kc-value">{taken} {L("days")}</div>
        </div>
        <div className="kpi-card accent-green">
          <div className="kc-label">{L("leaveRemaining")}</div>
          <div className="kc-value">{(accrued - taken).toLocaleString(locale === "fr" ? "fr-FR" : "en-US")} {L("days")}</div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h2>{L("employee")}</h2></div>
        <div className="panel-body">
          <EmployeeForm action={updateEmployee} employee={e} locale={locale} departments={depts.map((d) => d.department!).filter(Boolean)} />
        </div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-head">
            <h3>{L("navLeaveRequests")}</h3>
            <Link className="link" href={`/rh/conges?employee=${e.id}`}>{L("newLeave")} →</Link>
          </div>
          {e.leaveRequests.length === 0 ? (
            <div className="empty">{L("noLeave")}</div>
          ) : (
            <table>
              <tbody>
                {e.leaveRequests.map((l) => (
                  <tr key={l.id}>
                    <td>{txEnum(locale, "leave_", l.type)}</td>
                    <td className="muted">{fmtDate(l.startDate, locale)} → {fmtDate(l.endDate, locale)}</td>
                    <td className="num">{l.days} {L("days")}</td>
                    <td><span className={`badge ${l.status === "approved" ? "success" : l.status === "rejected" ? "danger" : "warn"}`}>{txEnum(locale, "leaveStatus_", l.status)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {roleAtLeast(staff.role, "administrator") && (
          <div className="panel">
            <div className="panel-head"><h3>{L("navPayslips")}</h3></div>
            {e.payslips.length === 0 ? (
              <div className="empty">{L("noPayslips")}</div>
            ) : (
              <table>
                <tbody>
                  {e.payslips.map((p) => (
                    <tr key={p.id}>
                      <td><Link className="link" href={`/paie/bulletins/${p.id}`}>{p.period}</Link></td>
                      <td className="num">{money(p.grossMinor, "MAD", locale)}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{money(p.netPayMinor, "MAD", locale)}</td>
                      <td><span className={`badge ${p.status === "draft" ? "warn" : "success"}`}>{txEnum(locale, "payStatus_", p.status)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
