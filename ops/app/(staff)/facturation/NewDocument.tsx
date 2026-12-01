import Link from "next/link";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, type ErpKey } from "@/lib/i18n-erp";
import { computeQuoteTotal } from "@/lib/money";
import { money } from "@/lib/format";
import { DOC_LIST_PATH } from "@/lib/invoicing";
import { createDocument } from "./actions";
import SubmitButton from "../SubmitButton";
import { Icon } from "../ModuleIcons";

type CreatableKind = "invoice" | "purchase_order" | "delivery_note";

const LIST_TITLE: Record<CreatableKind, ErpKey> = {
  invoice: "invoicesTitle",
  purchase_order: "purchaseOrdersTitle",
  delivery_note: "deliveryNotesTitle",
};

const SUBTITLE: Record<CreatableKind, ErpKey> = {
  invoice: "newInvoiceSubtitle",
  purchase_order: "purchaseOrdersSubtitle",
  delivery_note: "deliveryNotesSubtitle",
};

// The "new document" screen shared by invoices, purchase orders and delivery notes. Two ways in:
// from a booking (lines, selling prices and internal costs carried over from the accepted quote),
// or for a customer — whose billing profile (ICE, address, VAT, currency, payment terms) is
// copied onto the draft.
export default async function NewDocument({ kind, preBooking, preCustomer }: { kind: CreatableKind; preBooking?: string; preCustomer?: string }) {
  const locale = await getLocale();
  const L = (k: ErpKey) => tx(locale, k);

  const [bookings, customers, alreadyMade] = await Promise.all([
    prisma.booking.findMany({
      where: { status: { not: "cancelled" } },
      include: { trip: { include: { customer: true } }, quote: { include: { lines: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.customer.findMany({
      where: { archivedAt: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true, clientType: true, _count: { select: { invoices: true } } },
    }),
    prisma.invoice.findMany({ where: { kind, status: { not: "cancelled" }, tripId: { not: null } }, select: { tripId: true } }),
  ]);
  const done = new Set(alreadyMade.map((i) => i.tripId));
  const billing = customers.filter((c) => c.clientType || c._count.invoices > 0);
  const others = customers.filter((c) => !c.clientType && c._count.invoices === 0);

  return (
    <div>
      <div className="crumbs">
        <Link href={DOC_LIST_PATH[kind]}>{L(LIST_TITLE[kind])}</Link> › {L(`newDoc_${kind}` as ErpKey)}
      </div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modFacturation")}</div>
          <h1>{L(`newDoc_${kind}` as ErpKey)}</h1>
          <p className="muted">{L(SUBTITLE[kind])}</p>
        </div>
      </div>
      <div className="grid-2">
        <div className="panel">
          <div className="panel-head">
            <h2>{L("freeDocument")}</h2>
            <Icon name="user" size={18} className="gold-text" />
          </div>
          <div className="panel-body">
            <p className="muted" style={{ marginTop: 0, fontSize: "0.82rem" }}>{L("newDocSubtitle")}</p>
            <form action={createDocument}>
              <input type="hidden" name="source" value="free" />
              <input type="hidden" name="kind" value={kind} />
              <div className="form-grid">
                <label className="field span-all">
                  {L("colClient")}
                  <select name="customerId" defaultValue={preCustomer ?? ""}>
                    <option value="">{L("chooseCustomer")}</option>
                    {billing.length > 0 && (
                      <optgroup label={L("billingClientsGroup")}>
                        {billing.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                            {c.clientType ? ` — ${L(`clientType_${c.clientType}` as ErpKey)}` : ""}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {others.length > 0 && (
                      <optgroup label={L("otherCustomersGroup")}>
                        {others.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </label>
                <label className="field span-all">
                  {L("newCustomerName")}
                  <input type="text" name="newCustomerName" />
                </label>
              </div>
              <div className="form-actions" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                <Link className="link" href="/facturation/clients/nouveau" style={{ fontSize: "0.8rem" }}>{L("clientNotListed")} →</Link>
                <SubmitButton className="btn btn-gold" pendingLabel={L("saving")}>{L("create")}</SubmitButton>
              </div>
            </form>
          </div>
        </div>
        <div className="panel">
          <div className="panel-head">
            <h2>{L("fromBooking")}</h2>
            <Icon name="calendar" size={18} className="gold-text" />
          </div>
          <div className="panel-body">
            <p className="muted" style={{ marginTop: 0, fontSize: "0.82rem" }}>{L("fromBookingHelp")}</p>
            {bookings.length === 0 ? (
              <div className="empty">{L("noBookingsToInvoice")}</div>
            ) : (
              <form action={createDocument}>
                <input type="hidden" name="source" value="booking" />
                <input type="hidden" name="kind" value={kind} />
                <label className="field">
                  {L("navBookings")}
                  <select name="bookingId" required defaultValue={preBooking ?? ""}>
                    <option value="" disabled>{L("chooseBooking")}</option>
                    {bookings.map((b) => {
                      const total = computeQuoteTotal(b.quote.lines, b.quote.currency);
                      return (
                        <option key={b.id} value={b.id}>
                          {b.trip.reference ?? "—"} · {b.trip.customer.name}
                          {b.quote.label ? ` · ${b.quote.label}` : ""}
                          {total != null ? ` · ${money(total, b.quote.currency, locale, 0)}` : ""}
                          {done.has(b.tripId) ? " ✓" : ""}
                        </option>
                      );
                    })}
                  </select>
                </label>
                <div className="form-actions">
                  <SubmitButton className="btn btn-gold" pendingLabel={L("saving")}>{L("create")}</SubmitButton>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
