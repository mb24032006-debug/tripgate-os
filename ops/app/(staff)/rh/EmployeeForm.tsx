import type { Locale } from "@/lib/i18n";
import { tx, txEnum } from "@/lib/i18n-erp";
import { dateInput } from "@/lib/format";
import SubmitButton from "../SubmitButton";

type Emp = {
  id: string;
  matricule: string | null;
  firstName: string;
  lastName: string;
  cin: string | null;
  cnssNumber: string | null;
  birthDate: Date | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  jobTitle: string | null;
  department: string | null;
  hireDate: Date;
  contractType: string;
  contractEnd: Date | null;
  trialEnd: Date | null;
  baseSalaryMinor: number;
  maritalStatus: string | null;
  dependants: number;
  notes: string | null;
};

// One form for creating and editing an employee — the HR record and the payroll inputs together.
export default function EmployeeForm({
  action,
  employee,
  locale,
  departments,
}: {
  action: (fd: FormData) => Promise<void>;
  employee?: Emp;
  locale: Locale;
  departments: string[];
}) {
  const L = (k: Parameters<typeof tx>[1]) => tx(locale, k);
  const e = employee;
  return (
    <form action={action}>
      {e && <input type="hidden" name="employeeId" value={e.id} />}
      <div className="form-grid">
        <label className="field">{L("firstName")}<input type="text" name="firstName" defaultValue={e?.firstName} required /></label>
        <label className="field">{L("lastName")}<input type="text" name="lastName" defaultValue={e?.lastName} required /></label>
        <label className="field">{L("matricule")}<input type="text" name="matricule" defaultValue={e?.matricule ?? ""} /></label>
        <label className="field">{L("cin")}<input type="text" name="cin" defaultValue={e?.cin ?? ""} /></label>
        <label className="field">{L("cnssNumber")}<input type="text" name="cnssNumber" defaultValue={e?.cnssNumber ?? ""} /></label>
        <label className="field">{L("birthDate")}<input type="date" name="birthDate" defaultValue={dateInput(e?.birthDate)} /></label>
        <label className="field">{L("email")}<input type="email" name="email" defaultValue={e?.email ?? ""} /></label>
        <label className="field">{L("phone")}<input type="text" name="phone" defaultValue={e?.phone ?? ""} /></label>
        <label className="field span-2">{L("address")}<input type="text" name="address" defaultValue={e?.address ?? ""} /></label>
        <label className="field">{L("jobTitle")}<input type="text" name="jobTitle" defaultValue={e?.jobTitle ?? ""} /></label>
        <label className="field">{L("department")}
          <input type="text" name="department" list="departments" defaultValue={e?.department ?? ""} />
          <datalist id="departments">{departments.map((d) => <option key={d} value={d} />)}</datalist>
        </label>
        <label className="field">{L("hireDate")}<input type="date" name="hireDate" defaultValue={dateInput(e?.hireDate ?? new Date())} required /></label>
        <label className="field">{L("contractType")}
          <select name="contractType" defaultValue={e?.contractType ?? "cdi"}>
            {["cdi", "cdd", "anapec", "internship", "freelance"].map((c) => <option key={c} value={c}>{txEnum(locale, "contract_", c)}</option>)}
          </select>
        </label>
        <label className="field">{L("contractEnd")}<input type="date" name="contractEnd" defaultValue={dateInput(e?.contractEnd)} /></label>
        <label className="field">{L("trialEnd")}<input type="date" name="trialEnd" defaultValue={dateInput(e?.trialEnd)} /></label>
        <label className="field">{L("baseSalary")}<input type="text" inputMode="decimal" name="baseSalary" defaultValue={e ? (e.baseSalaryMinor / 100).toFixed(2) : ""} placeholder="0,00" required /></label>
        <label className="field">{L("maritalStatus")}
          <select name="maritalStatus" defaultValue={e?.maritalStatus ?? ""}>
            <option value="">—</option>
            {["single", "married", "divorced", "widowed"].map((m) => <option key={m} value={m}>{txEnum(locale, "marital_", m)}</option>)}
          </select>
        </label>
        <label className="field">{L("dependants")}<input type="number" name="dependants" min={0} max={20} defaultValue={e?.dependants ?? 0} /></label>
        <label className="field span-all">{L("notes")}<textarea name="notes" rows={2} defaultValue={e?.notes ?? ""} /></label>
      </div>
      <div className="form-actions">
        <SubmitButton className="btn btn-gold" pendingLabel={L("saving")}>{e ? L("save") : L("create")}</SubmitButton>
      </div>
    </form>
  );
}
