import type { Locale } from "@/lib/i18n";
import { tx } from "@/lib/i18n-erp";
import { amountInWords, invoiceTotals, lineAmounts } from "@/lib/invoicing";
import { fmtDate, money } from "@/lib/format";

type Company = {
  legalName: string;
  tradeName: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  ice: string | null;
  rc: string | null;
  taxId: string | null;
  patente: string | null;
  cnss: string | null;
  bankName: string | null;
  rib: string | null;
  invoiceFooter: string | null;
} | null;

type Doc = {
  number: string | null;
  kind: string;
  clientName: string;
  clientIce: string | null;
  clientAddress: string | null;
  issueDate: Date;
  dueDate: Date | null;
  currency: string;
  vatRegime: string;
  notes: string | null;
  lines: { id: string; description: string; quantity: number; unitPriceMinor: number; vatRate: number; unitCostMinor: number }[];
  creditedInvoice?: { number: string | null } | null;
};

// The invoice as the customer receives it — the same component renders the live preview beside the
// editor and the print/PDF page, so what you see while typing is exactly what gets printed. Legal
// mentions follow Moroccan practice: issuer ICE / IF / RC / patente / CNSS, customer ICE, VAT by
// rate, total in words. The internal cost price is never rendered here.
export default function InvoiceDocument({ doc, company, locale }: { doc: Doc; company: Company; locale: Locale }) {
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const margin = doc.vatRegime === "margin";
  const t = invoiceTotals(doc.lines, doc.vatRegime);
  const isCredit = doc.kind === "credit_note";
  const title = isCredit ? L("creditNoteHeader") : L("invoiceHeader");
  const m = (v: number) => money(v, doc.currency, locale);
  const ids = company
    ? [
        company.ice && `${L("sellerIce")} ${company.ice}`,
        company.taxId && `${L("sellerIf")} ${company.taxId}`,
        company.rc && `${L("sellerRc")} ${company.rc}`,
        company.patente && `${L("sellerPatente")} ${company.patente}`,
        company.cnss && `${L("sellerCnss")} ${company.cnss}`,
      ].filter(Boolean)
    : [];

  return (
    <div className="doc-sheet">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 20, alignItems: "flex-start" }}>
        <div>
          <img src="/brand/tripgate-logo-horizontal.png" alt="TripGate" style={{ height: 40, width: "auto" }} />
          <div style={{ marginTop: 10, fontWeight: 700 }}>{company?.legalName ?? "TRIPGATE SARL"}</div>
          <div className="doc-muted" style={{ fontSize: 12 }}>
            {[company?.address, company?.city].filter(Boolean).join(", ")}
            {company?.phone && <div>{company.phone}{company.email ? ` · ${company.email}` : ""}</div>}
            {company?.website && <div>{company.website}</div>}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontFamily: "var(--font-cormorant), serif", fontSize: 30, fontWeight: 600, color: "#0d1628", lineHeight: 1 }}>{title}</div>
          <div style={{ fontWeight: 700, marginTop: 6 }}>N° {doc.number ?? `— ${L("draftNumber")} —`}</div>
          <div className="doc-muted" style={{ fontSize: 12, marginTop: 4 }}>
            {L("issueDate")} : {fmtDate(doc.issueDate, locale)}
            {doc.dueDate && !isCredit && <div>{L("dueDate")} : {fmtDate(doc.dueDate, locale)}</div>}
            {isCredit && doc.creditedInvoice?.number && <div>{L("creditsInvoice", { number: doc.creditedInvoice.number })}</div>}
          </div>
        </div>
      </div>

      <div className="doc-band" />

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <div style={{ minWidth: 280, border: "1px solid #e2dac7", borderRadius: 8, padding: "10px 14px", background: "#fbf8f1" }}>
          <div className="doc-muted" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".08em" }}>{L("clientBlock")}</div>
          <div style={{ fontWeight: 700, fontSize: 14 }}>{doc.clientName}</div>
          {doc.clientAddress && <div style={{ whiteSpace: "pre-line" }}>{doc.clientAddress}</div>}
          {doc.clientIce && <div>ICE : {doc.clientIce}</div>}
        </div>
      </div>

      <table style={{ marginTop: 18 }}>
        <thead>
          <tr>
            <th>{L("colDescription")}</th>
            <th className="num">{L("colQty")}</th>
            <th className="num">{margin ? L("colUnitPriceTtc") : L("colUnitPriceHt")}</th>
            {!margin && <th className="num">{L("colVatRate")}</th>}
            <th className="num">{margin ? L("colTtc") : L("colHt")}</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.length === 0 && (
            <tr>
              <td colSpan={5} className="doc-muted" style={{ textAlign: "center" }}>—</td>
            </tr>
          )}
          {doc.lines.map((l) => {
            const a = lineAmounts(l, doc.vatRegime);
            return (
              <tr key={l.id}>
                <td>{l.description}</td>
                <td className="num">{l.quantity}</td>
                <td className="num">{m(l.unitPriceMinor)}</td>
                {!margin && <td className="num">{l.vatRate} %</td>}
                <td className="num">{m(margin ? a.ttcMinor : a.htMinor)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <table className="doc-totals" style={{ width: "auto", minWidth: 300 }}>
          <tbody>
            {margin ? (
              <>
                <tr className="grand">
                  <td>{isCredit ? L("totalTtc") : L("netToPay")}</td>
                  <td className="num">{m(t.ttcMinor)}</td>
                </tr>
              </>
            ) : (
              <>
                <tr>
                  <td>{L("totalHt")}</td>
                  <td className="num">{m(t.htMinor)}</td>
                </tr>
                {t.byRate.map(([rate, r]) => (
                  <tr key={rate}>
                    <td>
                      {L("totalVat")} {rate} %
                    </td>
                    <td className="num">{m(r.vatMinor)}</td>
                  </tr>
                ))}
                <tr className="grand">
                  <td>{isCredit ? L("totalTtc") : L("netToPay")}</td>
                  <td className="num">{m(t.ttcMinor)}</td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>

      <p style={{ marginTop: 14, fontStyle: "italic" }}>
        {L("amountInWords", { doc: isCredit ? L("creditNoteHeader").toLowerCase() : L("invoiceHeader").toLowerCase(), words: amountInWords(t.ttcMinor, doc.currency, locale) })}
      </p>
      {margin && <p className="doc-muted" style={{ fontSize: 11.5 }}>{L("marginSchemeMention")}</p>}
      {doc.notes && <p style={{ whiteSpace: "pre-line" }}>{doc.notes}</p>}

      {(company?.rib || company?.invoiceFooter) && (
        <div style={{ marginTop: 14, fontSize: 12 }}>
          {company?.rib && (
            <div>
              <strong>{L("paymentTerms")} :</strong> {company.bankName ? `${company.bankName} — ` : ""}
              {L("sellerRib")} {company.rib}
            </div>
          )}
          {company?.invoiceFooter && <div style={{ whiteSpace: "pre-line", marginTop: 4 }}>{company.invoiceFooter}</div>}
        </div>
      )}

      <div className="doc-band" style={{ height: 2, margin: "22px 0 8px" }} />
      <div className="doc-muted" style={{ fontSize: 10.5, textAlign: "center" }}>
        {company?.legalName ?? "TRIPGATE SARL"}
        {ids.length > 0 && ` · ${ids.join(" · ")}`}
      </div>
    </div>
  );
}
