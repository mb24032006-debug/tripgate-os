import { getLocale } from "@/lib/i18n";
import { tx } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { getPayrollRates } from "@/lib/payroll";
import { resetPayrollRates, savePayrollRates } from "../actions";
import SubmitButton from "../../SubmitButton";
import ConfirmSubmitButton from "../../ConfirmSubmitButton";

export const dynamic = "force-dynamic";

export default async function PayrollSettingsPage() {
  await requireStaffPage("administrator");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1]) => tx(locale, k);
  const r = await getPayrollRates();
  const brackets = [...r.irBrackets, ...Array(Math.max(0, 8 - r.irBrackets.length)).fill(null)].slice(0, 8);
  const num = (name: keyof typeof r, label: Parameters<typeof tx>[1]) => (
    <label className="field">{L(label)}<input type="text" inputMode="decimal" name={name} defaultValue={String(r[name])} required /></label>
  );
  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modPaie")}</div>
          <h1>{L("payrollSettingsTitle")}</h1>
          <p className="muted" style={{ maxWidth: 720 }}>{L("payrollSettingsSubtitle")}</p>
        </div>
        <form action={resetPayrollRates}>
          <ConfirmSubmitButton className="btn" confirmMessage={L("resetDefaults") + " ?"}>{L("resetDefaults")}</ConfirmSubmitButton>
        </form>
      </div>
      <form action={savePayrollRates}>
        <div className="panel">
          <div className="panel-head"><h3>{L("irBracketsHeading")}</h3></div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{L("bracketUpTo")}</th>
                  <th>{L("bracketRate")}</th>
                  <th>{L("bracketDeduction")}</th>
                </tr>
              </thead>
              <tbody>
                {brackets.map((b, i) => (
                  <tr key={i}>
                    <td><input type="text" inputMode="decimal" name={`b${i}_upTo`} defaultValue={b?.upTo ?? ""} placeholder={b ? "∞" : ""} /></td>
                    <td><input type="text" inputMode="decimal" name={`b${i}_rate`} defaultValue={b?.rate ?? ""} /></td>
                    <td><input type="text" inputMode="decimal" name={`b${i}_deduction`} defaultValue={b?.deduction ?? ""} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="panel">
          <div className="panel-head"><h3>{L("contributionsHeading")}</h3></div>
          <div className="panel-body form-grid">
            {num("cnssEmployee", "cnssEmployeeRate")}
            {num("cnssEmployer", "cnssEmployerRate")}
            {num("cnssCeiling", "cnssCeiling")}
            {num("amoEmployee", "amoEmployeeRate")}
            {num("amoEmployer", "amoEmployerRate")}
            {num("familyAllowance", "familyAllowanceRate")}
            {num("tfp", "tfpRate")}
          </div>
        </div>
        <div className="panel">
          <div className="panel-head"><h3>{L("profExpensesHeading")}</h3></div>
          <div className="panel-body form-grid">
            {num("profLowRate", "profLowRate")}
            {num("profHighRate", "profHighRate")}
            {num("profThreshold", "profThreshold")}
            {num("profCap", "profCap")}
            {num("familyPerPerson", "familyPerPerson")}
            {num("familyMaxPersons", "familyMaxPersons")}
          </div>
        </div>
        <div className="form-actions" style={{ marginBottom: 18 }}>
          <SubmitButton className="btn btn-gold" pendingLabel={L("saving")}>{L("save")}</SubmitButton>
        </div>
      </form>
    </div>
  );
}
