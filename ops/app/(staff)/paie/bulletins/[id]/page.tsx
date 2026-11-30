import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, txEnum, MONTHS } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { deletePayslip, setPayslipStatus, updatePayslip } from "../../actions";
import PayslipDocument from "../../PayslipDocument";
import SubmitButton from "../../../SubmitButton";
import ConfirmSubmitButton from "../../../ConfirmSubmitButton";
import { Icon } from "../../../ModuleIcons";

export const dynamic = "force-dynamic";

const amt = (minor: number) => (minor / 100).toFixed(2);

export default async function PayslipPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaffPage("administrator");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const { id } = await params;
  const [slip, company] = await Promise.all([
    prisma.payslip.findUnique({ where: { id }, include: { employee: true } }),
    prisma.companyProfile.findFirst(),
  ]);
  if (!slip) notFound();
  const [y, mo] = slip.period.split("-").map(Number);
  const draft = slip.status === "draft";

  return (
    <div>
      <div className="crumbs">
        <Link href={`/paie/bulletins?period=${slip.period}`}>{L("payslipsTitle")} · {MONTHS[locale][mo - 1]} {y}</Link> › {slip.employee.firstName} {slip.employee.lastName}
      </div>
      <div className="page-head">
        <div>
          <h1>{L("payslipTitle")} — {slip.employee.firstName} {slip.employee.lastName}</h1>
          <p className="muted"><span className={`badge ${draft ? "warn" : "success"}`}>{txEnum(locale, "payStatus_", slip.status)}</span></p>
        </div>
        <div className="actions">
          <a className="btn" href={`/print/bulletin/${slip.id}`} target="_blank" rel="noreferrer"><Icon name="print" size={15} /> {L("print")}</a>
          {draft && (
            <form action={deletePayslip}>
              <input type="hidden" name="payslipId" value={slip.id} />
              <ConfirmSubmitButton className="btn btn-ghost" confirmMessage={L("confirmDelete")}>{L("delete")}</ConfirmSubmitButton>
            </form>
          )}
          <form action={setPayslipStatus}>
            <input type="hidden" name="payslipId" value={slip.id} />
            {slip.status === "draft" && <button className="btn btn-gold" name="status" value="validated" type="submit">{L("validate")}</button>}
            {slip.status === "validated" && (
              <>
                <button className="btn" name="status" value="draft" type="submit">{L("payStatus_draft")}</button>{" "}
                <button className="btn btn-gold" name="status" value="paid" type="submit">{L("markPaid")}</button>
              </>
            )}
          </form>
        </div>
      </div>
      <div className="editor-split">
        <div>
          <div className="panel">
            <div className="panel-head"><h3>{L("variablesHeading")}</h3></div>
            <div className="panel-body">
              <form action={updatePayslip}>
                <input type="hidden" name="payslipId" value={slip.id} />
                <fieldset disabled={!draft} style={{ border: "none", padding: 0, margin: 0 }}>
                  <div className="form-grid">
                    <label className="field">{L("baseSalaryLine")}<input type="text" inputMode="decimal" name="baseSalary" defaultValue={amt(slip.baseSalaryMinor)} /></label>
                    <label className="field">{L("bonuses")}<input type="text" inputMode="decimal" name="bonuses" defaultValue={amt(slip.bonusesMinor)} /></label>
                    <label className="field">{L("overtime")}<input type="text" inputMode="decimal" name="overtime" defaultValue={amt(slip.overtimeMinor)} /></label>
                    <label className="field">{L("allowances")}<input type="text" inputMode="decimal" name="allowances" defaultValue={amt(slip.allowancesMinor)} /></label>
                    <label className="field">{L("advance")}<input type="text" inputMode="decimal" name="advance" defaultValue={amt(slip.advanceMinor)} /></label>
                  </div>
                  {draft && (
                    <div className="form-actions">
                      <SubmitButton className="btn btn-primary" pendingLabel={L("saving")}>{L("recompute")}</SubmitButton>
                    </div>
                  )}
                </fieldset>
              </form>
            </div>
          </div>
          <p className="muted" style={{ fontSize: "0.76rem" }}>{L("payrollDisclaimer")}</p>
        </div>
        <div className="preview">
          <PayslipDocument slip={slip} company={company} locale={locale} />
        </div>
      </div>
    </div>
  );
}
