import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, txEnum } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { invoiceTotals, lineAmounts, loadInvoiceLedger, STATUS_BADGE, VAT_RATES } from "@/lib/invoicing";
import { dateInput, fmtDate, money } from "@/lib/format";
import {
  addInvoiceLine,
  addInvoicePayment,
  cancelInvoice,
  createCreditNote,
  deleteDraftInvoice,
  deleteInvoicePayment,
  issueInvoice,
  removeInvoiceLine,
  updateInvoiceHeader,
  updateInvoiceLine,
} from "../../actions";
import InvoiceDocument from "../../InvoiceDocument";
import SubmitButton from "../../../SubmitButton";
import ConfirmSubmitButton from "../../../ConfirmSubmitButton";
import { Icon } from "../../../ModuleIcons";

export const dynamic = "force-dynamic";

const amountInput = (minor: number) => (minor / 100).toFixed(2);

// One screen for an invoice's whole life: edit while draft (with the printed document updating on
// the right), issue, collect payments, credit. Issued documents are read-only by design.
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const { id } = await params;

  const [invoice, company, ledgerRow] = await Promise.all([
    prisma.invoice.findUnique({
      where: { id },
      include: {
        lines: { orderBy: { sortOrder: "asc" } },
        payments: { orderBy: { paidAt: "asc" } },
        trip: { select: { id: true, reference: true } },
        creditedInvoice: { select: { id: true, number: true } },
        creditNotes: { select: { id: true, number: true, status: true, totalTtcMinor: true } },
      },
    }),
    prisma.companyProfile.findFirst(),
    loadInvoiceLedger({ id }),
  ]);
  if (!invoice) notFound();
  const row = ledgerRow[0];
  const draft = invoice.status === "draft";
  const margin = invoice.vatRegime === "margin";
  const t = invoiceTotals(invoice.lines, invoice.vatRegime);
  const m = (v: number) => money(v, invoice.currency, locale);
  const isCredit = invoice.kind === "credit_note";

  return (
    <div>
      <div className="crumbs">
        <Link href={isCredit ? "/facturation/avoirs" : "/facturation/factures"}>{isCredit ? L("creditNotesTitle") : L("invoicesTitle")}</Link> ›{" "}
        {invoice.number ?? L("draftNumber")}
      </div>
      <div className="page-head">
        <div>
          <h1>
            {isCredit ? L("creditNoteHeader") : L("invoiceHeader")} {invoice.number ?? ""}
          </h1>
          <p className="muted" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span className={`badge ${STATUS_BADGE[row.display]}`}>{L(`invStatus_${row.display}`)}</span>
            {invoice.clientName} · {m(invoice.totalTtcMinor)}
            {invoice.trip && (
              <>
                {" · "}
                <Link className="link" href={`/trips/${invoice.trip.id}`}>{L("linkedTrip")} {invoice.trip.reference}</Link>
              </>
            )}
            {invoice.creditedInvoice && (
              <>
                {" · "}
                <Link className="link" href={`/facturation/factures/${invoice.creditedInvoice.id}`}>{L("creditsInvoice", { number: invoice.creditedInvoice.number ?? "" })}</Link>
              </>
            )}
          </p>
        </div>
        <div className="actions">
          <a className="btn" href={`/print/facture/${invoice.id}`} target="_blank" rel="noreferrer">
            <Icon name="print" size={15} /> {L("print")}
          </a>
          {draft && (
            <>
              <form action={deleteDraftInvoice}>
                <input type="hidden" name="invoiceId" value={invoice.id} />
                <ConfirmSubmitButton className="btn btn-ghost" confirmMessage={L("confirmDelete")}>{L("deleteDraft")}</ConfirmSubmitButton>
              </form>
              <form action={issueInvoice}>
                <input type="hidden" name="invoiceId" value={invoice.id} />
                <ConfirmSubmitButton className="btn btn-gold" confirmMessage={L("issueConfirm")}>{L("issueInvoice")}</ConfirmSubmitButton>
              </form>
            </>
          )}
          {!draft && invoice.status !== "cancelled" && invoice.payments.length === 0 && (
            <form action={cancelInvoice}>
              <input type="hidden" name="invoiceId" value={invoice.id} />
              <ConfirmSubmitButton className="btn btn-ghost" confirmMessage={L("cancelConfirm")}>{L("cancelInvoice")}</ConfirmSubmitButton>
            </form>
          )}
          {!draft && !isCredit && invoice.status !== "cancelled" && (
            <form action={createCreditNote}>
              <input type="hidden" name="invoiceId" value={invoice.id} />
              <SubmitButton className="btn" pendingLabel={L("saving")}>
                <Icon name="undo" size={15} /> {L("createCreditNote")}
              </SubmitButton>
            </form>
          )}
        </div>
      </div>

      {!company?.ice && <div className="alert-item warn" style={{ marginBottom: 14 }}><span className="dot" />{L("companyMissing")} <Link className="link" href="/settings">{L("settings")} →</Link></div>}

      <div className="editor-split">
        <div>
          <div className="panel">
            <div className="panel-head">
              <h3>{L("clientBlock")}</h3>
            </div>
            <div className="panel-body">
              {draft ? (
                <form action={updateInvoiceHeader}>
                  <input type="hidden" name="invoiceId" value={invoice.id} />
                  <div className="form-grid">
                    <label className="field span-2">{L("colClient")}<input type="text" name="clientName" defaultValue={invoice.clientName} required /></label>
                    <label className="field">{L("clientIce")}<input type="text" name="clientIce" defaultValue={invoice.clientIce ?? ""} /></label>
                    <label className="field span-all">{L("clientAddress")}<textarea name="clientAddress" rows={2} defaultValue={invoice.clientAddress ?? ""} /></label>
                    <label className="field">{L("issueDate")}<input type="date" name="issueDate" defaultValue={dateInput(invoice.issueDate)} /></label>
                    <label className="field">{L("dueDate")}<input type="date" name="dueDate" defaultValue={dateInput(invoice.dueDate)} /></label>
                    <label className="field">{L("currency")}
                      <select name="currency" defaultValue={invoice.currency}>
                        {["MAD", "EUR", "USD", "SAR"].map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </label>
                    <label className="field span-2">{L("vatRegime")}
                      <select name="vatRegime" defaultValue={invoice.vatRegime}>
                        <option value="standard">{L("vatRegime_standard")}</option>
                        <option value="margin">{L("vatRegime_margin")}</option>
                      </select>
                    </label>
                    <label className="field span-all">{L("notes")}<textarea name="notes" rows={2} defaultValue={invoice.notes ?? ""} /></label>
                  </div>
                  <p className="muted" style={{ fontSize: "0.74rem", margin: "8px 0 0" }}>{L("vatRegimeHelp")}</p>
                  <div className="form-actions">
                    <SubmitButton className="btn btn-primary" pendingLabel={L("saving")}>{L("save")}</SubmitButton>
                  </div>
                </form>
              ) : (
                <div className="form-grid" style={{ fontSize: "0.85rem" }}>
                  <div><div className="muted">{L("colClient")}</div><strong>{invoice.clientName}</strong></div>
                  <div><div className="muted">{L("clientIce")}</div>{invoice.clientIce ?? "—"}</div>
                  <div><div className="muted">{L("issueDate")}</div>{fmtDate(invoice.issueDate, locale)}</div>
                  <div><div className="muted">{L("dueDate")}</div>{fmtDate(invoice.dueDate, locale)}</div>
                  <div><div className="muted">{L("vatRegime")}</div>{L(margin ? "vatRegime_margin" : "vatRegime_standard")}</div>
                </div>
              )}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <h3>{L("linesHeading")}</h3>
              <span className="muted" style={{ fontSize: "0.72rem" }}>{L("costNeverPrinted")}</span>
            </div>
            {draft ? (
              <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {invoice.lines.map((l) => {
                  const a = lineAmounts(l, invoice.vatRegime);
                  return (
                    <div key={l.id} className="line-edit">
                      <form action={updateInvoiceLine} className="line-grid">
                        <input type="hidden" name="lineId" value={l.id} />
                        <label className="field desc">{L("colDescription")}<input type="text" name="description" defaultValue={l.description} required /></label>
                        <label className="field">{L("colQty")}<input type="number" name="quantity" min={1} defaultValue={l.quantity} /></label>
                        <label className="field">{margin ? L("colUnitPriceTtc") : L("colUnitPriceHt")}<input type="text" inputMode="decimal" name="unitPrice" defaultValue={amountInput(l.unitPriceMinor)} /></label>
                        <label className="field">{L("colVatRate")}
                          <select name="vatRate" defaultValue={l.vatRate}>
                            {VAT_RATES.map((r) => <option key={r} value={r}>{r} %</option>)}
                          </select>
                        </label>
                        <label className="field gold-text">{L("colUnitCost")}<input type="text" inputMode="decimal" name="unitCost" defaultValue={amountInput(l.unitCostMinor)} /></label>
                        <div className="line-total">
                          <span className="muted">{L("colLineTotal")}</span>
                          <strong>{m(margin ? a.ttcMinor : a.htMinor)}</strong>
                        </div>
                        <div className="line-actions">
                          <SubmitButton className="btn btn-sm" pendingLabel="…">{L("save")}</SubmitButton>
                        </div>
                      </form>
                      <form action={removeInvoiceLine} className="line-remove">
                        <input type="hidden" name="lineId" value={l.id} />
                        <button className="btn btn-sm btn-ghost" type="submit" aria-label={L("removeLine")} title={L("removeLine")}>✕</button>
                      </form>
                    </div>
                  );
                })}
                <div className="line-edit new">
                  <form action={addInvoiceLine} className="line-grid">
                    <input type="hidden" name="invoiceId" value={invoice.id} />
                    <label className="field desc">{L("colDescription")}<input type="text" name="description" required /></label>
                    <label className="field">{L("colQty")}<input type="number" name="quantity" min={1} defaultValue={1} /></label>
                    <label className="field">{margin ? L("colUnitPriceTtc") : L("colUnitPriceHt")}<input type="text" inputMode="decimal" name="unitPrice" placeholder="0,00" required /></label>
                    <label className="field">{L("colVatRate")}
                      <select name="vatRate" defaultValue={20}>
                        {VAT_RATES.map((r) => <option key={r} value={r}>{r} %</option>)}
                      </select>
                    </label>
                    <label className="field gold-text">{L("colUnitCost")}<input type="text" inputMode="decimal" name="unitCost" placeholder="0,00" /></label>
                    <div className="line-actions" style={{ gridColumn: "span 2" }}>
                      <SubmitButton className="btn btn-sm btn-gold" pendingLabel="…">
                        <Icon name="plus" size={13} /> {L("addLine")}
                      </SubmitButton>
                    </div>
                  </form>
                </div>
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{L("colDescription")}</th>
                      <th className="num">{L("colQty")}</th>
                      <th className="num">{margin ? L("colUnitPriceTtc") : L("colUnitPriceHt")}</th>
                      <th>{L("colVatRate")}</th>
                      <th className="num gold-text">{L("colUnitCost")}</th>
                      <th className="num">{L("colLineTotal")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.lines.map((l) => {
                      const a = lineAmounts(l, invoice.vatRegime);
                      return (
                        <tr key={l.id}>
                          <td>{l.description}</td>
                          <td className="num">{l.quantity}</td>
                          <td className="num">{m(l.unitPriceMinor)}</td>
                          <td>{l.vatRate} %</td>
                          <td className="num gold-text">{m(l.unitCostMinor)}</td>
                          <td className="num">{m(margin ? a.ttcMinor : a.htMinor)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="totals-box">
              {!margin && (
                <>
                  <span>{L("totalHt")}</span><span className="num">{m(t.htMinor)}</span>
                </>
              )}
              <span>{margin ? L("vatOnMargin") : L("totalVat")}</span><span className="num">{m(t.vatMinor)}</span>
              <span className="grand">{L("totalTtc")}</span><span className="num grand">{m(t.ttcMinor)}</span>
              <span className="internal">{L("colUnitCost")}</span><span className="num internal">{m(t.costMinor)}</span>
              <span className="internal">{L("marginLabel")}</span><span className="num internal">{m(t.marginMinor)}</span>
            </div>
          </div>

          {!draft && invoice.status !== "cancelled" && (
            <div className="panel">
              <div className="panel-head">
                <h3>{L("paymentsHeading")}</h3>
                <span style={{ fontSize: "0.84rem" }}>{L("balanceDue")} : <strong>{m(row.balanceMinor)}</strong></span>
              </div>
              {invoice.payments.length === 0 ? (
                <div className="empty">{L("noPayments")}</div>
              ) : (
                <table>
                  <tbody>
                    {invoice.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="muted">{fmtDate(p.paidAt, locale)}</td>
                        <td>{txEnum(locale, "method_", p.method)}</td>
                        <td className="muted">{p.reference ?? ""}</td>
                        <td className="num" style={{ fontWeight: 700 }}>{m(p.amountMinor)}</td>
                        <td style={{ width: 40 }}>
                          <form action={deleteInvoicePayment}>
                            <input type="hidden" name="paymentId" value={p.id} />
                            <ConfirmSubmitButton className="btn btn-sm btn-ghost" confirmMessage={L("confirmDelete")}>✕</ConfirmSubmitButton>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {row.balanceMinor > 0 && (
                <div className="panel-body" style={{ borderTop: "1px solid var(--color-border)" }}>
                  <form action={addInvoicePayment}>
                    <input type="hidden" name="invoiceId" value={invoice.id} />
                    <div className="form-grid">
                      <label className="field">{L("paymentDate")}<input type="date" name="paidAt" defaultValue={dateInput(new Date())} /></label>
                      <label className="field">{L("amount")}<input type="text" inputMode="decimal" name="amount" defaultValue={amountInput(row.balanceMinor)} required /></label>
                      <label className="field">{L("paymentMethod")}
                        <select name="method" defaultValue="transfer">
                          {["transfer", "cash", "check", "card", "other"].map((k) => <option key={k} value={k}>{txEnum(locale, "method_", k)}</option>)}
                        </select>
                      </label>
                      <label className="field">{L("reference")}<input type="text" name="reference" /></label>
                    </div>
                    <div className="form-actions">
                      <SubmitButton className="btn btn-gold" pendingLabel={L("saving")}>{L("recordPayment")}</SubmitButton>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {invoice.creditNotes.length > 0 && (
            <div className="panel">
              <div className="panel-head"><h3>{L("creditNotesForInvoice")}</h3></div>
              <table>
                <tbody>
                  {invoice.creditNotes.map((c) => (
                    <tr key={c.id}>
                      <td><Link className="link" href={`/facturation/factures/${c.id}`}>{c.number ?? L("draftNumber")}</Link></td>
                      <td>{L(`invStatus_${c.status === "draft" ? "draft" : c.status === "cancelled" ? "cancelled" : "issued"}`)}</td>
                      <td className="num">{m(c.totalTtcMinor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="preview">
          <InvoiceDocument doc={invoice} company={company} locale={locale} />
        </div>
      </div>
    </div>
  );
}
