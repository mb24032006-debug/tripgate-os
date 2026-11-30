import type { Locale } from "@/lib/i18n";
import { tx, txEnum, MONTHS } from "@/lib/i18n-erp";
import type { PayslipDetails } from "@/lib/payroll";
import { fmtDate, money } from "@/lib/format";

type Slip = {
  period: string;
  baseSalaryMinor: number;
  seniorityBonusMinor: number;
  bonusesMinor: number;
  overtimeMinor: number;
  allowancesMinor: number;
  advanceMinor: number;
  grossMinor: number;
  cnssEmployeeMinor: number;
  amoEmployeeMinor: number;
  irMinor: number;
  netPayMinor: number;
  employerChargesMinor: number;
  employerCostMinor: number;
  details: string;
  employee: {
    firstName: string;
    lastName: string;
    matricule: string | null;
    cin: string | null;
    cnssNumber: string | null;
    jobTitle: string | null;
    hireDate: Date;
    contractType: string;
    maritalStatus: string | null;
    dependants: number;
  };
};

// The payslip as handed to the employee — same component for the on-screen preview and print.
export default function PayslipDocument({ slip, company, locale }: { slip: Slip; company: { legalName: string; address: string | null; city: string | null; cnss: string | null; ice: string | null } | null; locale: Locale }) {
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const d = JSON.parse(slip.details) as PayslipDetails;
  const m = (v: number) => money(v, "MAD", locale);
  const [y, mo] = slip.period.split("-").map(Number);
  const e = slip.employee;
  const pctFmt = (v: number) => `${v.toLocaleString(locale === "fr" ? "fr-FR" : "en-US")} %`;
  const row = (label: string, base: string, rate: string, gain: number | null, ret: number | null) => (
    <tr>
      <td>{label}</td>
      <td className="num">{base}</td>
      <td className="num">{rate}</td>
      <td className="num">{gain != null ? m(gain) : ""}</td>
      <td className="num">{ret != null ? m(ret) : ""}</td>
    </tr>
  );

  return (
    <div className="doc-sheet">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 20 }}>
        <div>
          <img src="/brand/tripgate-logo-horizontal.png" alt="TripGate" style={{ height: 36, width: "auto" }} />
          <div style={{ fontWeight: 700, marginTop: 8 }}>{company?.legalName ?? "TRIPGATE SARL"}</div>
          <div className="doc-muted" style={{ fontSize: 12 }}>
            {[company?.address, company?.city].filter(Boolean).join(", ")}
            {company?.cnss && <div>CNSS : {company.cnss}{company.ice ? ` · ICE : ${company.ice}` : ""}</div>}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontFamily: "var(--font-cormorant), serif", fontSize: 28, fontWeight: 600, color: "#0d1628", lineHeight: 1 }}>{L("payslipTitle")}</div>
          <div style={{ fontWeight: 700, marginTop: 6 }}>{MONTHS[locale][mo - 1]} {y}</div>
        </div>
      </div>
      <div className="doc-band" />
      <table style={{ fontSize: 12 }}>
        <tbody>
          <tr>
            <td><span className="doc-muted">{L("employee")}</span><br /><strong>{e.lastName.toUpperCase()} {e.firstName}</strong></td>
            <td><span className="doc-muted">{L("matricule")}</span><br />{e.matricule ?? "—"}</td>
            <td><span className="doc-muted">{L("cin")}</span><br />{e.cin ?? "—"}</td>
            <td><span className="doc-muted">{L("cnssNumber")}</span><br />{e.cnssNumber ?? "—"}</td>
          </tr>
          <tr>
            <td><span className="doc-muted">{L("jobTitle")}</span><br />{e.jobTitle ?? "—"}</td>
            <td><span className="doc-muted">{L("hireDate")}</span><br />{fmtDate(e.hireDate, locale)}</td>
            <td><span className="doc-muted">{L("contractType")}</span><br />{txEnum(locale, "contract_", e.contractType)}</td>
            <td><span className="doc-muted">{L("dependants")}</span><br />{e.dependants} · {txEnum(locale, "marital_", e.maritalStatus)}</td>
          </tr>
        </tbody>
      </table>

      <table style={{ marginTop: 14 }}>
        <thead>
          <tr>
            <th>{L("label")}</th>
            <th className="num">{L("base")}</th>
            <th className="num">{L("rate")}</th>
            <th className="num">{L("gainsShort")}</th>
            <th className="num">{L("retainedShort")}</th>
          </tr>
        </thead>
        <tbody>
          {row(L("baseSalaryLine"), "", "", slip.baseSalaryMinor, null)}
          {slip.seniorityBonusMinor > 0 && row(L("seniorityBonus", { pct: d.seniorityRatePct }), m(slip.baseSalaryMinor), pctFmt(d.seniorityRatePct), slip.seniorityBonusMinor, null)}
          {slip.bonusesMinor > 0 && row(L("bonuses"), "", "", slip.bonusesMinor, null)}
          {slip.overtimeMinor > 0 && row(L("overtime"), "", "", slip.overtimeMinor, null)}
          <tr>
            <td style={{ fontWeight: 700 }}>{L("grossTaxable")}</td>
            <td></td>
            <td></td>
            <td className="num" style={{ fontWeight: 700 }}>{m(slip.grossMinor)}</td>
            <td></td>
          </tr>
          {row(L("cnssLine"), m(d.cnssBaseMinor), pctFmt(d.rates.cnssEmployee), null, slip.cnssEmployeeMinor)}
          {row(L("amoLine"), m(slip.grossMinor), pctFmt(d.rates.amoEmployee), null, slip.amoEmployeeMinor)}
          <tr className="doc-muted">
            <td>{L("profExpenses", { pct: d.profRate })}</td>
            <td className="num">{m(slip.grossMinor)}</td>
            <td className="num">{pctFmt(d.profRate)}</td>
            <td className="num" colSpan={2}>{m(d.profExpensesMinor)}</td>
          </tr>
          <tr className="doc-muted">
            <td>{L("netTaxable")}</td>
            <td></td>
            <td></td>
            <td className="num" colSpan={2}>{m(d.netTaxableMinor)}</td>
          </tr>
          {d.familyDeductionMinor > 0 && (
            <tr className="doc-muted">
              <td>{L("familyDeduction")}</td>
              <td></td>
              <td></td>
              <td className="num" colSpan={2}>{m(d.familyDeductionMinor)}</td>
            </tr>
          )}
          {row(L("irLine"), m(d.netTaxableMinor), pctFmt(d.irBracketRate), null, slip.irMinor)}
          {slip.allowancesMinor > 0 && row(L("allowances"), "", "", slip.allowancesMinor, null)}
          {slip.advanceMinor > 0 && row(L("advance"), "", "", null, slip.advanceMinor)}
        </tbody>
      </table>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <table className="doc-totals" style={{ width: "auto", minWidth: 280 }}>
          <tbody>
            <tr className="grand">
              <td>{L("netPay")}</td>
              <td className="num">{m(slip.netPayMinor)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 16, fontSize: 11.5 }} className="doc-muted">
        <strong>{L("employerContributions")} : </strong>
        {L("employerCnss")} {m(d.employerCnssMinor)} · {L("employerFamily")} {m(d.employerFamilyMinor)} · {L("employerTfp")} {m(d.employerTfpMinor)} · {L("employerAmo")} {m(d.employerAmoMinor)} — {L("employerCost")} {m(slip.employerCostMinor)}
      </div>
    </div>
  );
}
