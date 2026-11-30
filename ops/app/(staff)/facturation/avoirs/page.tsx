import { getLocale } from "@/lib/i18n";
import { tx } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { loadInvoiceLedger } from "@/lib/invoicing";
import InvoiceTable from "../InvoiceTable";

export const dynamic = "force-dynamic";

// Credit notes are created from the invoice they correct (Facture › Créer un avoir), never from
// scratch — so every avoir is traceable to the number it cancels.
export default async function CreditNotesPage() {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const rows = await loadInvoiceLedger({ kind: "credit_note" });
  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{tx(locale, "modFacturation")}</div>
          <h1>{tx(locale, "creditNotesTitle")}</h1>
          <p className="muted">{tx(locale, "creditNotesSubtitle")}</p>
        </div>
      </div>
      <div className="panel">
        <InvoiceTable rows={rows} locale={locale} emptyLabel={tx(locale, "noCreditNotes")} />
      </div>
    </div>
  );
}
