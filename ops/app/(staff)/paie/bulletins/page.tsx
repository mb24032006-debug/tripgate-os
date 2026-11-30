import Link from "next/link";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, txEnum, MONTHS } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { money, periodOf } from "@/lib/format";
import { generatePayslips } from "../actions";
import SubmitButton from "../../SubmitButton";

export const dynamic = "force-dynamic";

export default async function PayslipsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  await requireStaffPage("administrator");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const { period: pRaw } = await searchParams;
  const period = pRaw && /^\d{4}-\d{2}$/.test(pRaw) ? pRaw : periodOf(new Date());
  const [y, mo] = period.split("-").map(Number);
  const slips = await prisma.payslip.findMany({ where: { period }, include: { employee: true }, orderBy: { employee: { lastName: "asc" } } });
  const t = (k: "grossMinor" | "cnssEmployeeMinor" | "amoEmployeeMinor" | "irMinor" | "netPayMinor" | "employerCostMinor") => slips.reduce((s, x) => s + x[k], 0);
  const prev = periodOf(new Date(y, mo - 2, 1));
  const next = periodOf(new Date(y, mo, 1));

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modPaie")}</div>
          <h1>{L("payslipsTitle")} · {MONTHS[locale][mo - 1]} {y}</h1>
          <p className="muted">{L("payslipsSubtitle")}</p>
        </div>
        <div className="actions">
          <Link className="btn btn-sm" href={`/paie/bulletins?period=${prev}`}>{L("prevMonth")}</Link>
          <Link className="btn btn-sm" href={`/paie/bulletins?period=${next}`}>{L("nextMonth")}</Link>
          <form action={generatePayslips}>
            <input type="hidden" name="period" value={period} />
            <SubmitButton className="btn btn-gold" pendingLabel={L("saving")}>{L("generatePayslips")}</SubmitButton>
          </form>
        </div>
      </div>
      <p className="muted" style={{ fontSize: "0.78rem", marginTop: -8 }}>{L("generateHelp")}</p>
      <div className="panel">
        {slips.length === 0 ? (
          <div className="empty">{L("noPayslips")}</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{L("employee")}</th>
                  <th className="num">{L("colGross")}</th>
                  <th className="num">{L("colCnss")}</th>
                  <th className="num">{L("colAmo")}</th>
                  <th className="num">{L("colIr")}</th>
                  <th className="num">{L("colNet")}</th>
                  <th className="num">{L("colEmployerCost")}</th>
                  <th>{L("status")}</th>
                </tr>
              </thead>
              <tbody>
                {slips.map((s) => (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 700 }}><Link className="link" href={`/paie/bulletins/${s.id}`}>{s.employee.lastName.toUpperCase()} {s.employee.firstName}</Link></td>
                    <td className="num">{money(s.grossMinor, "MAD", locale)}</td>
                    <td className="num muted">{money(s.cnssEmployeeMinor, "MAD", locale)}</td>
                    <td className="num muted">{money(s.amoEmployeeMinor, "MAD", locale)}</td>
                    <td className="num muted">{money(s.irMinor, "MAD", locale)}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{money(s.netPayMinor, "MAD", locale)}</td>
                    <td className="num">{money(s.employerCostMinor, "MAD", locale)}</td>
                    <td><span className={`badge ${s.status === "draft" ? "warn" : "success"}`}>{txEnum(locale, "payStatus_", s.status)}</span></td>
                  </tr>
                ))}
                <tr>
                  <td style={{ fontWeight: 700 }}>{L("total")}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{money(t("grossMinor"), "MAD", locale)}</td>
                  <td className="num">{money(t("cnssEmployeeMinor"), "MAD", locale)}</td>
                  <td className="num">{money(t("amoEmployeeMinor"), "MAD", locale)}</td>
                  <td className="num">{money(t("irMinor"), "MAD", locale)}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{money(t("netPayMinor"), "MAD", locale)}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{money(t("employerCostMinor"), "MAD", locale)}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="muted" style={{ fontSize: "0.76rem" }}>{L("payrollDisclaimer")}</p>
    </div>
  );
}
