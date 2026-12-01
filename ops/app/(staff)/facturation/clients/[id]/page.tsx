import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, txEnum, type ErpKey } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { docHref, ICE_EXPECTED, loadInvoiceLedger, STATUS_BADGE } from "@/lib/invoicing";
import { fmtDate, money, moneyByCurrency } from "@/lib/format";
import { createDocument } from "../../actions";
import { updateBillingClient } from "../actions";
import ClientForm from "../ClientForm";
import SubmitButton from "../../../SubmitButton";
import { Icon, type IconName } from "../../../ModuleIcons";

export const dynamic = "force-dynamic";

const NEW_DOCS: { kind: "invoice" | "purchase_order" | "delivery_note"; icon: IconName; label: ErpKey }[] = [
  { kind: "purchase_order", icon: "cart", label: "navPurchaseOrder" },
  { kind: "delivery_note", icon: "box", label: "navDeliveryNote" },
  { kind: "invoice", icon: "receipt", label: "navNewInvoice" },
];

// A billing client's card: their profile (editable), what they've been billed and still owe, every
// document made for them, and one-click creation of the next one.
export default async function BillingClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: ErpKey) => tx(locale, k);
  const { id } = await params;
  const { saved, error } = await searchParams;

  const [client, docs] = await Promise.all([prisma.customer.findUnique({ where: { id } }), loadInvoiceLedger({ customerId: id })]);
  if (!client) notFound();

  const billed = docs.filter((d) => d.kind === "invoice" && (d.status === "issued" || d.status === "paid"));
  const invoicedTxt = moneyByCurrency(billed.map((d) => ({ currency: d.currency, minor: d.totalTtcMinor - d.creditedMinor })), locale);
  const paidTxt = moneyByCurrency(billed.map((d) => ({ currency: d.currency, minor: d.paidMinor })), locale);
  const dueTxt = moneyByCurrency(billed.map((d) => ({ currency: d.currency, minor: d.balanceMinor })), locale);
  const toProcess = docs.filter((d) => (d.kind === "purchase_order" || d.kind === "delivery_note") && d.status === "issued").length;
  const iceMissing = !client.ice && ICE_EXPECTED.has(client.clientType ?? "");

  return (
    <div>
      <div className="crumbs">
        <Link href="/facturation/clients">{L("clientsTitle")}</Link> › {client.name}
      </div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("billingProfile")}</div>
          <h1>{client.name}</h1>
          <p className="muted" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {client.clientType && <span className="badge">{L(`clientType_${client.clientType}` as ErpKey)}</span>}
            {client.ice ? <span>ICE {client.ice}</span> : iceMissing && <span className="badge warn">{L("iceMissing")}</span>}
            {!client.vatApplicable && <span className="badge int">{L("vatNo")}</span>}
            <Link className="link" href={`/customers/${client.id}`}>{L("crmCard")} →</Link>
          </p>
        </div>
      </div>

      {saved && <p className="alert-item success" style={{ marginTop: 0 }}><span className="dot" />{L("clientSaved")}</p>}
      {error && <p className="alert-item danger" style={{ marginTop: 0 }}><span className="dot" />{L(`err_${error}` as ErpKey)}</p>}

      <div className="kpi-grid">
        <div className="kpi-card accent-blue">
          <div className="kc-label">{L("colInvoiced")}</div>
          <div className="kc-value">{invoicedTxt === "—" ? money(0, client.currency ?? "MAD", locale) : invoicedTxt}</div>
          <div className="kc-sub">{billed.length === 1 ? L("invoiceCountOne") : tx(locale, "invoiceCountMany", { count: billed.length })}</div>
        </div>
        <div className="kpi-card accent-green">
          <div className="kc-label">{L("colPaid")}</div>
          <div className="kc-value">{paidTxt === "—" ? money(0, client.currency ?? "MAD", locale) : paidTxt}</div>
          <div className="kc-sub">{client.paymentTerms ? L(`term_${client.paymentTerms}` as ErpKey) : "—"}</div>
        </div>
        <div className="kpi-card accent-rose">
          <div className="kc-label">{L("colOutstanding")}</div>
          <div className="kc-value">{dueTxt === "—" ? money(0, client.currency ?? "MAD", locale) : dueTxt}</div>
          <div className="kc-sub">{toProcess} {L("docsOpen").toLowerCase()}</div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h3>{L("newDocFor")}</h3>
        </div>
        <div className="panel-body" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {NEW_DOCS.map((d) => (
            <form key={d.kind} action={createDocument}>
              <input type="hidden" name="source" value="free" />
              <input type="hidden" name="kind" value={d.kind} />
              <input type="hidden" name="customerId" value={client.id} />
              <SubmitButton className={`btn${d.kind === "invoice" ? " btn-gold" : ""}`} pendingLabel={L("saving")}>
                <Icon name={d.icon} size={15} /> {L(d.label)}
              </SubmitButton>
            </form>
          ))}
        </div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-head">
            <h3>{L("billingProfile")}</h3>
          </div>
          <div className="panel-body">
            <ClientForm
              action={updateBillingClient}
              locale={locale}
              defaults={{
                id: client.id,
                name: client.name,
                clientType: client.clientType,
                ice: client.ice,
                address: client.address,
                vatApplicable: client.vatApplicable,
                paymentTerms: client.paymentTerms,
                currency: client.currency,
                notes: client.notes,
              }}
            />
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h3>{L("clientDocuments")}</h3>
            <span className="muted" style={{ fontSize: "0.76rem" }}>{docs.length}</span>
          </div>
          {docs.length === 0 ? (
            <div className="empty">{L("noDocsForClient")}</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{L("colDocument")}</th>
                    <th>{L("colIssueDate")}</th>
                    <th className="num">{L("colTtc")}</th>
                    <th>{L("status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <Link className="link" href={docHref(d.kind, d.id)} style={{ fontWeight: 700 }}>
                          {d.number ?? L("draftNumber")}
                        </Link>
                        <div className="muted" style={{ fontSize: "0.72rem" }}>{txEnum(locale, "kind_", d.kind)}</div>
                      </td>
                      <td className="muted">{fmtDate(d.issueDate, locale)}</td>
                      <td className="num">{money(d.totalTtcMinor, d.currency, locale)}</td>
                      <td>
                        <span className={`badge ${STATUS_BADGE[d.display]}`}>{L(`invStatus_${d.display}`)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
