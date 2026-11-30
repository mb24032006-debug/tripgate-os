import Link from "next/link";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, txEnum } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { dateInput, fmtDate } from "@/lib/format";
import { createLeaveRequest, decideLeaveRequest, deleteLeaveRequest } from "../actions";
import SubmitButton from "../../SubmitButton";
import ConfirmSubmitButton from "../../ConfirmSubmitButton";

export const dynamic = "force-dynamic";

export default async function LeavePage({ searchParams }: { searchParams: Promise<{ employee?: string }> }) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const { employee: preEmployee } = await searchParams;
  const [employees, requests] = await Promise.all([
    prisma.employee.findMany({ where: { status: "active" }, orderBy: { lastName: "asc" } }),
    prisma.leaveRequest.findMany({ include: { employee: true }, orderBy: [{ status: "asc" }, { startDate: "desc" }] }),
  ]);
  const pending = requests.filter((r) => r.status === "pending");
  const history = requests.filter((r) => r.status !== "pending");
  const today = new Date();

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modRh")}</div>
          <h1>{L("leaveTitle")}</h1>
          <p className="muted">{L("leaveSubtitle")}</p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h3>{L("newLeave")}</h3></div>
        <div className="panel-body">
          {employees.length === 0 ? (
            <div className="empty">{L("noEmployees")}</div>
          ) : (
            <form action={createLeaveRequest}>
              <div className="form-grid">
                <label className="field">{L("employee")}
                  <select name="employeeId" defaultValue={preEmployee ?? ""} required>
                    <option value="" disabled>—</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.lastName.toUpperCase()} {e.firstName}</option>)}
                  </select>
                </label>
                <label className="field">{L("leaveType")}
                  <select name="type" defaultValue="paid">
                    {["paid", "sick", "unpaid", "exceptional", "maternity"].map((k) => <option key={k} value={k}>{txEnum(locale, "leave_", k)}</option>)}
                  </select>
                </label>
                <label className="field">{L("startDate")}<input type="date" name="startDate" defaultValue={dateInput(today)} required /></label>
                <label className="field">{L("endDate")}<input type="date" name="endDate" defaultValue={dateInput(today)} required /></label>
                <label className="field span-all">{L("reason")}<input type="text" name="reason" /></label>
              </div>
              <div className="form-actions">
                <SubmitButton className="btn btn-gold" pendingLabel={L("saving")}>{L("add")}</SubmitButton>
              </div>
            </form>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h3>{L("leaveStatus_pending")} ({pending.length})</h3></div>
        {pending.length === 0 ? (
          <div className="empty">{L("noLeave")}</div>
        ) : (
          <table>
            <tbody>
              {pending.map((r) => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 700 }}><Link className="link" href={`/rh/salaries/${r.employeeId}`}>{r.employee.lastName.toUpperCase()} {r.employee.firstName}</Link></td>
                  <td>{txEnum(locale, "leave_", r.type)}</td>
                  <td className="muted">{fmtDate(r.startDate, locale)} → {fmtDate(r.endDate, locale)}</td>
                  <td className="num">{r.days} {L("days")}</td>
                  <td className="muted">{r.reason ?? ""}</td>
                  <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                    <form action={decideLeaveRequest} style={{ display: "inline" }}>
                      <input type="hidden" name="leaveId" value={r.id} />
                      <button className="btn btn-sm btn-gold" name="decision" value="approved" type="submit">{L("approve")}</button>{" "}
                      <button className="btn btn-sm" name="decision" value="rejected" type="submit">{L("reject")}</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="panel">
        <div className="panel-head"><h3>{L("navFollowUp")}</h3></div>
        {history.length === 0 ? (
          <div className="empty">{L("noLeave")}</div>
        ) : (
          <table>
            <tbody>
              {history.map((r) => (
                <tr key={r.id}>
                  <td><Link className="link" href={`/rh/salaries/${r.employeeId}`}>{r.employee.lastName.toUpperCase()} {r.employee.firstName}</Link></td>
                  <td>{txEnum(locale, "leave_", r.type)}</td>
                  <td className="muted">{fmtDate(r.startDate, locale)} → {fmtDate(r.endDate, locale)}</td>
                  <td className="num">{r.days} {L("days")}</td>
                  <td><span className={`badge ${r.status === "approved" ? "success" : "danger"}`}>{txEnum(locale, "leaveStatus_", r.status)}</span></td>
                  <td style={{ width: 40 }}>
                    <form action={deleteLeaveRequest}>
                      <input type="hidden" name="leaveId" value={r.id} />
                      <ConfirmSubmitButton className="btn btn-sm btn-ghost" confirmMessage={L("confirmDelete")}>✕</ConfirmSubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
