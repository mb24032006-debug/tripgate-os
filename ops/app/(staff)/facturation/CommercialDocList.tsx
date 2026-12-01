import Link from "next/link";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, txEnum, type ErpKey } from "@/lib/i18n-erp";
import { displayStatus, docHref, DOC_LIST_PATH, STATUS_BADGE } from "@/lib/invoicing";
import { fmtDate, money } from "@/lib/format";
import { Icon } from "../ModuleIcons";

type Kind = "purchase_order" | "delivery_note";

const COPY: Record<Kind, { title: ErpKey; subtitle: ErpKey; empty: ErpKey; create: ErpKey; newHref: string }> = {
  purchase_order: {
    title: "purchaseOrdersTitle",
    subtitle: "purchaseOrdersSubtitle",
    empty: "noPurchaseOrders",
    create: "newDoc_purchase_order",
    newHref: "/facturation/bons-de-commande/nouveau",
  },
  delivery_note: {
    title: "deliveryNotesTitle",
    subtitle: "deliveryNotesSubtitle",
    empty: "noDeliveryNotes",
    create: "newDoc_delivery_note",
    newHref: "/facturation/bons-de-livraison/nouveau",
  },
};

const FILTERS: { key: string; label: ErpKey }[] = [
  { key: "all", label: "all" },
  { key: "draft", label: "invStatus_draft" },
  { key: "open", label: "docsOpen" },
  { key: "converted", label: "docsConverted" },
  { key: "cancelled", label: "invStatus_cancelled" },
];

// Purchase orders and delivery notes: commercial documents that lead to an invoice. "À traiter"
// = issued and not yet turned into the next document.
export default async function CommercialDocList({ kind, status, q }: { kind: Kind; status: string; q: string }) {
  const locale = await getLocale();
  const L = (k: ErpKey) => tx(locale, k);
  const copy = COPY[kind];
  const rows = await prisma.invoice.findMany({
    where: {
      kind,
      ...(q ? { OR: [{ clientName: { contains: q, mode: "insensitive" } }, { number: { contains: q, mode: "insensitive" } }] } : {}),
    },
    include: {
      source: { select: { id: true, kind: true, number: true } },
      derived: { where: { status: { not: "cancelled" } }, select: { id: true, kind: true, number: true } },
    },
    orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
  });
  const withStatus = rows.map((r) => ({ ...r, display: displayStatus(r, 0) }));
  const shown = withStatus.filter((r) => {
    if (status === "draft") return r.display === "draft";
    if (status === "open") return r.display === "issued";
    if (status === "converted") return r.display === "converted";
    if (status === "cancelled") return r.display === "cancelled";
    return true;
  });
  const count = (k: string) => (k === "all" ? withStatus.length : withStatus.filter((r) => (k === "open" ? r.display === "issued" : r.display === k)).length);
  const base = DOC_LIST_PATH[kind];

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modFacturation")}</div>
          <h1>{L(copy.title)}</h1>
          <p className="muted">{L(copy.subtitle)}</p>
        </div>
        <div className="actions">
          <form className="inline-form">
            <input type="hidden" name="status" value={status} />
            <input type="text" name="q" defaultValue={q} placeholder={`${L("colNumber")} / ${L("colClient")}`} />
          </form>
          <Link href={copy.newHref} className="btn btn-gold">
            <Icon name="plus" size={15} /> {L(copy.create)}
          </Link>
        </div>
      </div>
      <div className="tabs">
        {FILTERS.map((f) => (
          <Link key={f.key} href={`${base}?status=${f.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`tab${status === f.key ? " on" : ""}`}>
            {L(f.label)} · {count(f.key)}
          </Link>
        ))}
      </div>
      <div className="panel">
        {shown.length === 0 ? (
          <div className="empty">{L(copy.empty)}</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{L("colNumber")}</th>
                  <th>{L("colClient")}</th>
                  <th>{L("colIssueDate")}</th>
                  <th className="num">{L("colTtc")}</th>
                  <th>{L("linkedDocs")}</th>
                  <th>{L("status")}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 700 }}>
                      <Link className="link" href={docHref(r.kind, r.id)}>{r.number ?? L("draftNumber")}</Link>
                    </td>
                    <td>
                      {r.customerId ? <Link className="link" href={`/facturation/clients/${r.customerId}`}>{r.clientName}</Link> : r.clientName}
                    </td>
                    <td className="muted">{fmtDate(r.issueDate, locale)}</td>
                    <td className="num">{money(r.totalTtcMinor, r.currency, locale)}</td>
                    <td style={{ fontSize: "0.78rem" }}>
                      <div className="doc-flow">
                        {r.source && (
                          <>
                            <Link className="link" href={docHref(r.source.kind, r.source.id)}>{r.source.number ?? txEnum(locale, "kind_", r.source.kind)}</Link>
                            <span className="arrow">→</span>
                          </>
                        )}
                        <span className="muted">{r.number ?? "…"}</span>
                        {r.derived.map((d) => (
                          <span key={d.id} style={{ display: "contents" }}>
                            <span className="arrow">→</span>
                            <Link className="link" href={docHref(d.kind, d.id)}>{d.number ?? `${txEnum(locale, "kind_", d.kind)} (${L("invStatus_draft").toLowerCase()})`}</Link>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${STATUS_BADGE[r.display]}`}>{L(`invStatus_${r.display}`)}</span>
                    </td>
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
