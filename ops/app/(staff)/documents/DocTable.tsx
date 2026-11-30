import type { Locale } from "@/lib/i18n";
import { tx } from "@/lib/i18n-erp";
import { daysBetween, fmtDate } from "@/lib/format";
import { deleteCompanyDocument } from "./actions";
import ConfirmSubmitButton from "../ConfirmSubmitButton";
import { Icon } from "../ModuleIcons";

type Doc = { id: string; folder: string; title: string; reference: string | null; issuedAt: Date | null; expiresAt: Date | null; fileUrl: string | null; description: string | null };

export function ExpiryBadge({ date, locale }: { date: Date | null; locale: Locale }) {
  if (!date) return <span className="muted">—</span>;
  const n = daysBetween(new Date(), date);
  if (n < 0) return <span className="badge danger">{tx(locale, "expiredSince", { n: -n })}</span>;
  if (n <= 60) return <span className="badge warn">{tx(locale, "expiresIn", { n })}</span>;
  return <span className="badge success">{fmtDate(date, locale)}</span>;
}

export default function DocTable({ docs, locale, showFolder, canEdit }: { docs: Doc[]; locale: Locale; showFolder?: boolean; canEdit: boolean }) {
  const L = (k: Parameters<typeof tx>[1]) => tx(locale, k);
  if (docs.length === 0) return <div className="empty">{L("noDocuments")}</div>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{L("reference")}</th>
            <th>{L("docTitle")}</th>
            {showFolder && <th>{L("folderLabel")}</th>}
            <th>{L("issuedAt")}</th>
            <th>{L("expiresAt")}</th>
            <th>{L("state")}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {docs.map((d) => (
            <tr key={d.id}>
              <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{d.reference ?? "—"}</td>
              <td>
                {d.title}
                {d.description && <div className="muted" style={{ fontSize: "0.74rem" }}>{d.description}</div>}
              </td>
              {showFolder && <td className="muted">{L(`folder_${d.folder}` as Parameters<typeof tx>[1])}</td>}
              <td className="muted">{fmtDate(d.issuedAt, locale)}</td>
              <td className="muted">{fmtDate(d.expiresAt, locale)}</td>
              <td><ExpiryBadge date={d.expiresAt} locale={locale} /></td>
              <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                {d.fileUrl && (
                  <a className="btn btn-sm" href={d.fileUrl} target="_blank" rel="noreferrer"><Icon name="file" size={13} /> {L("open")}</a>
                )}{" "}
                {canEdit && (
                  <form action={deleteCompanyDocument} style={{ display: "inline" }}>
                    <input type="hidden" name="id" value={d.id} />
                    <ConfirmSubmitButton className="btn btn-sm btn-ghost" confirmMessage={L("confirmDelete")}>✕</ConfirmSubmitButton>
                  </form>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
