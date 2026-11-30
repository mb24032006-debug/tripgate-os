import Link from "next/link";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, txEnum } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { fmtDate, money } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ReceiptsPage() {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1]) => tx(locale, k);
  const payments = await prisma.invoicePayment.findMany({
    include: { invoice: { select: { id: true, number: true, clientName: true, currency: true, kind: true } } },
    orderBy: { paidAt: "desc" },
  });
  const total = payments.filter((p) => p.invoice.kind === "invoice").reduce((s, p) => s + p.amountMinor, 0);
  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modFacturation")}</div>
          <h1>{L("receiptsTitle")}</h1>
          <p className="muted">{L("receiptsSubtitle")}</p>
        </div>
        <div className="kpi-card accent-green" style={{ minWidth: 220 }}>
          <div className="kc-label">{L("kpiCollected")}</div>
          <div className="kc-value">{money(total, "MAD", locale)}</div>
        </div>
      </div>
      <div className="panel">
        {payments.length === 0 ? (
          <div className="empty">{L("noReceipts")}</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{L("date")}</th>
                  <th>{L("colInvoice")}</th>
                  <th>{L("colClient")}</th>
                  <th>{L("colMethod")}</th>
                  <th>{L("reference")}</th>
                  <th className="num">{L("amount")}</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="muted">{fmtDate(p.paidAt, locale)}</td>
                    <td>
                      <Link className="link" href={`/facturation/factures/${p.invoice.id}`}>{p.invoice.number ?? L("draftNumber")}</Link>
                      {p.invoice.kind === "credit_note" && <span className="badge warn" style={{ marginLeft: 6 }}>{L("kind_credit_note")}</span>}
                    </td>
                    <td>{p.invoice.clientName}</td>
                    <td className="muted">{txEnum(locale, "method_", p.method)}</td>
                    <td className="muted">{p.reference ?? "—"}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{money(p.amountMinor, p.invoice.currency, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
