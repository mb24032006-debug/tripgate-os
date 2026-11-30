import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { tx } from "@/lib/i18n-erp";
import { STATUS_BADGE, type LedgerInvoice } from "@/lib/invoicing";
import { fmtDate, money } from "@/lib/format";

// Shared by the invoice and credit-note lists.
export default function InvoiceTable({ rows, locale, emptyLabel }: { rows: LedgerInvoice[]; locale: Locale; emptyLabel: string }) {
  const L = (k: Parameters<typeof tx>[1]) => tx(locale, k);
  if (rows.length === 0) return <div className="empty">{emptyLabel}</div>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{L("colNumber")}</th>
            <th>{L("colClient")}</th>
            <th>{L("colIssueDate")}</th>
            <th>{L("colDueDate")}</th>
            <th className="num">{L("colTtc")}</th>
            <th className="num">{L("colPaid")}</th>
            <th className="num">{L("colBalance")}</th>
            <th>{L("status")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <tr key={i.id}>
              <td style={{ fontWeight: 700 }}>
                <Link className="link" href={`/facturation/factures/${i.id}`}>{i.number ?? L("draftNumber")}</Link>
              </td>
              <td>{i.clientName}</td>
              <td className="muted">{fmtDate(i.issueDate, locale)}</td>
              <td className="muted">{i.kind === "invoice" ? fmtDate(i.dueDate, locale) : "—"}</td>
              <td className="num">{money(i.totalTtcMinor, i.currency, locale)}</td>
              <td className="num muted">{i.paidMinor ? money(i.paidMinor, i.currency, locale) : "—"}</td>
              <td className="num" style={{ fontWeight: i.balanceMinor ? 700 : 400 }}>{i.balanceMinor ? money(i.balanceMinor, i.currency, locale) : "—"}</td>
              <td>
                <span className={`badge ${STATUS_BADGE[i.display]}`}>{L(`invStatus_${i.display}`)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
