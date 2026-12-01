import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, txEnum, MONTHS, type ErpKey } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { dateInput, fmtDate, money, monthRange } from "@/lib/format";
import { BILLING_KINDS, loadInvoiceLedger, STATUS_BADGE } from "@/lib/invoicing";
import { FOLDERS } from "../../../categories";
import { addAccountingEntry, deleteAccountingEntry } from "../../../actions";
import SubmitButton from "../../../../SubmitButton";
import ConfirmSubmitButton from "../../../../ConfirmSubmitButton";
import { Icon } from "../../../../ModuleIcons";

export const dynamic = "force-dynamic";

const COUNTERPARTY_LABEL: Record<string, ErpKey> = {
  purchase: "counterparty_purchase",
  mission: "counterparty_mission",
  bank: "counterparty_bank",
  tax: "counterparty_tax",
  misc: "counterparty",
};

export default async function AccountingFolder({ params }: { params: Promise<{ year: string; month: string; category: string }> }) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const { year: ys, month: ms, category } = await params;
  const year = Number(ys);
  const month = Number(ms);
  const folder = FOLDERS.find((f) => f.key === category);
  if (!year || month < 1 || month > 12 || !folder) notFound();
  const { start, end } = monthRange(year, month - 1);
  const monthName = MONTHS[locale][month - 1];
  const defaultDate = new Date(year, month - 1, Math.min(new Date().getDate(), 28));

  const header = (
    <>
      <div className="crumbs">
        <Link href={`/comptabilite?year=${year}`}>{L("accountingTitle", { year })}</Link> ›{" "}
        <Link href={`/comptabilite/${year}/${month}`}>{monthName} {year}</Link> › {L(`cat_${folder.key}`)}
      </div>
      <div className="page-head">
        <div>
          <h1 style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Icon name={folder.icon} size={24} className="gold-text" /> {L(`cat_${folder.key}`)}
          </h1>
          <p className="muted">{L(`cat_${folder.key}Desc`)} · {monthName} {year}</p>
        </div>
      </div>
    </>
  );

  if (folder.key === "sales") {
    const rows = await loadInvoiceLedger({ kind: { in: [...BILLING_KINDS] }, issueDate: { gte: start, lt: end }, status: { notIn: ["draft", "cancelled"] } });
    const total = rows.reduce((s, r) => s + (r.kind === "credit_note" ? -1 : 1) * r.totalTtcMinor, 0);
    return (
      <div>
        {header}
        <p className="muted" style={{ fontSize: "0.8rem" }}>{L("salesFromInvoicing")}</p>
        <div className="panel">
          {rows.length === 0 ? (
            <div className="empty">{L("noEntries")}</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>{L("date")}</th>
                  <th>{L("colNumber")}</th>
                  <th>{L("colClient")}</th>
                  <th className="num">{L("colHt")}</th>
                  <th className="num">{L("colVat")}</th>
                  <th className="num">{L("colTtc")}</th>
                  <th>{L("status")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const s = r.kind === "credit_note" ? -1 : 1;
                  return (
                    <tr key={r.id}>
                      <td className="muted">{fmtDate(r.issueDate, locale)}</td>
                      <td><Link className="link" href={`/facturation/factures/${r.id}`}>{r.number}</Link></td>
                      <td>{r.clientName}</td>
                      <td className="num">{money(s * r.totalHtMinor, r.currency, locale)}</td>
                      <td className="num">{money(s * r.totalVatMinor, r.currency, locale)}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{money(s * r.totalTtcMinor, r.currency, locale)}</td>
                      <td><span className={`badge ${STATUS_BADGE[r.display]}`}>{L(`invStatus_${r.display}`)}</span></td>
                    </tr>
                  );
                })}
                <tr>
                  <td colSpan={5} style={{ fontWeight: 700 }}>{L("total")}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{money(total, "MAD", locale)}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  const entries = await prisma.accountingEntry.findMany({ where: { category: folder.key, date: { gte: start, lt: end } }, orderBy: { date: "asc" } });
  const total = entries.reduce((s, e) => s + (folder.key === "bank" && e.direction === "in" ? 1 : folder.key === "bank" ? -1 : 1) * e.amountTtcMinor, 0);

  return (
    <div>
      {header}
      <div className="panel">
        {entries.length === 0 ? (
          <div className="empty">{L("noEntries")}</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{L("date")}</th>
                  <th>{L("label")}</th>
                  <th>{L(COUNTERPARTY_LABEL[folder.key])}</th>
                  <th>{L("reference")}</th>
                  {folder.key === "tax" && <th>{L("taxType")}</th>}
                  {(folder.key === "bank" || folder.key === "misc") && <th>{L("direction")}</th>}
                  <th className="num">{L("amountTtc")}</th>
                  {folder.key === "purchase" && <th className="num">{L("vatDeductible")}</th>}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td className="muted">{fmtDate(e.date, locale)}</td>
                    <td>
                      {e.label}
                      {e.fileUrl && (
                        <a className="link" href={e.fileUrl} target="_blank" rel="noreferrer" style={{ marginLeft: 6 }} title={L("fileLink")}>
                          <Icon name="file" size={13} />
                        </a>
                      )}
                    </td>
                    <td>{e.counterparty ?? "—"}</td>
                    <td className="muted">{e.reference ?? "—"}</td>
                    {folder.key === "tax" && <td>{txEnum(locale, "tax_", e.taxType)}</td>}
                    {(folder.key === "bank" || folder.key === "misc") && (
                      <td><span className={`badge ${e.direction === "in" ? "success" : "warn"}`}>{L(e.direction === "in" ? "direction_in" : "direction_out")}</span></td>
                    )}
                    <td className="num" style={{ fontWeight: 700 }}>{money(e.amountTtcMinor, "MAD", locale)}</td>
                    {folder.key === "purchase" && <td className="num">{money(e.vatMinor, "MAD", locale)}</td>}
                    <td style={{ width: 40 }}>
                      <form action={deleteAccountingEntry}>
                        <input type="hidden" name="id" value={e.id} />
                        <ConfirmSubmitButton className="btn btn-sm btn-ghost" confirmMessage={L("confirmDelete")}>✕</ConfirmSubmitButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="totals-box">
              <span className="grand">{folder.key === "bank" ? L("kpiBankNet") : L("total")}</span>
              <span className="num grand">{money(total, "MAD", locale)}</span>
            </div>
          </div>
        )}
      </div>

      <div className="panel">
        <div className="panel-head"><h3>{L("addEntry")}</h3></div>
        <div className="panel-body">
          <form action={addAccountingEntry}>
            <input type="hidden" name="category" value={folder.key} />
            <div className="form-grid">
              <label className="field">{L("date")}<input type="date" name="date" defaultValue={dateInput(defaultDate)} required /></label>
              <label className="field span-2">{L("label")}<input type="text" name="label" required /></label>
              <label className="field">{L(COUNTERPARTY_LABEL[folder.key])}<input type="text" name="counterparty" /></label>
              <label className="field">{L("reference")}<input type="text" name="reference" /></label>
              <label className="field">{L("amountTtc")}<input type="text" inputMode="decimal" name="amount" placeholder="0,00" required /></label>
              {folder.key === "purchase" && <label className="field">{L("vatDeductible")}<input type="text" inputMode="decimal" name="vat" placeholder="0,00" /></label>}
              {folder.key === "tax" && (
                <label className="field">{L("taxType")}
                  <select name="taxType" defaultValue="tva">
                    {["tva", "is", "ir", "cnss", "other"].map((k) => <option key={k} value={k}>{txEnum(locale, "tax_", k)}</option>)}
                  </select>
                </label>
              )}
              {(folder.key === "bank" || folder.key === "misc") && (
                <label className="field">{L("direction")}
                  <select name="direction" defaultValue="out">
                    <option value="in">{L("direction_in")}</option>
                    <option value="out">{L("direction_out")}</option>
                  </select>
                </label>
              )}
              <label className="field span-2">{L("fileLink")}<input type="url" name="fileUrl" placeholder="https://drive.google.com/…" /></label>
              <label className="field span-all">{L("notes")}<input type="text" name="notes" /></label>
            </div>
            <p className="muted" style={{ fontSize: "0.74rem", margin: "6px 0 0" }}>{L("fileLinkHelp")}</p>
            <div className="form-actions">
              <SubmitButton className="btn btn-gold" pendingLabel={L("saving")}>{L("add")}</SubmitButton>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
