import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { computeQuoteTotal } from "@/lib/money";
import { money } from "@/lib/format";
import { createInvoice } from "../../actions";
import SubmitButton from "../../../SubmitButton";
import { Icon } from "../../../ModuleIcons";

export const dynamic = "force-dynamic";

// Two ways in: from a booking (lines, selling prices and internal costs carried over from the
// accepted quote — the synergy between the travel engine and invoicing), or a free-form invoice.
export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ booking?: string; customer?: string }> }) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1]) => tx(locale, k);
  const { booking: preBooking, customer: preCustomer } = await searchParams;

  const [bookings, customers, invoicedTrips] = await Promise.all([
    prisma.booking.findMany({
      where: { status: { not: "cancelled" } },
      include: { trip: { include: { customer: true } }, quote: { include: { lines: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.customer.findMany({ where: { archivedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.invoice.findMany({ where: { kind: "invoice", status: { not: "cancelled" }, tripId: { not: null } }, select: { tripId: true } }),
  ]);
  const invoiced = new Set(invoicedTrips.map((i) => i.tripId));

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modFacturation")}</div>
          <h1>{L("newInvoiceTitle")}</h1>
          <p className="muted">{L("newInvoiceSubtitle")}</p>
        </div>
      </div>
      <div className="grid-2">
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
              <form action={createInvoice}>
                <input type="hidden" name="source" value="booking" />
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
                          {invoiced.has(b.tripId) ? " ✓" : ""}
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
        <div className="panel">
          <div className="panel-head">
            <h2>{L("freeInvoice")}</h2>
            <Icon name="receipt" size={18} className="gold-text" />
          </div>
          <div className="panel-body">
            <form action={createInvoice}>
              <input type="hidden" name="source" value="free" />
              <div className="form-grid">
                <label className="field span-all">
                  {L("colClient")}
                  <select name="customerId" defaultValue={preCustomer ?? ""}>
                    <option value="">{L("chooseCustomer")}</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
                <label className="field span-all">
                  {L("newCustomerName")}
                  <input type="text" name="newCustomerName" />
                </label>
              </div>
              <div className="form-actions">
                <SubmitButton className="btn btn-gold" pendingLabel={L("saving")}>{L("create")}</SubmitButton>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
