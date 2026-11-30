import Link from "next/link";
import { getLocale } from "@/lib/i18n";
import { tx, type ErpKey } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { loadInvoiceLedger } from "@/lib/invoicing";
import { money } from "@/lib/format";
import InvoiceTable from "../InvoiceTable";
import { Icon } from "../../ModuleIcons";

export const dynamic = "force-dynamic";

const FILTERS: { key: string; label: ErpKey }[] = [
  { key: "all", label: "all" },
  { key: "draft", label: "invStatus_draft" },
  { key: "open", label: "kpiOutstanding" },
  { key: "overdue", label: "invStatus_overdue" },
  { key: "paid", label: "invStatus_paid" },
  { key: "cancelled", label: "invStatus_cancelled" },
];

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1]) => tx(locale, k);
  const { status = "all", q = "" } = await searchParams;
  const all = await loadInvoiceLedger({
    kind: "invoice",
    ...(q ? { OR: [{ clientName: { contains: q, mode: "insensitive" } }, { number: { contains: q, mode: "insensitive" } }] } : {}),
  });
  const rows = all.filter((i) => {
    if (status === "draft") return i.display === "draft";
    if (status === "open") return i.balanceMinor > 0;
    if (status === "overdue") return i.display === "overdue";
    if (status === "paid") return i.display === "paid";
    if (status === "cancelled") return i.display === "cancelled";
    return true;
  });
  const totalTtc = rows.filter((r) => r.status !== "cancelled" && r.status !== "draft").reduce((s, r) => s + r.totalTtcMinor, 0);
  const totalBalance = rows.reduce((s, r) => s + r.balanceMinor, 0);

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modFacturation")}</div>
          <h1>{L("invoicesTitle")}</h1>
          <p className="muted">{L("invoicesSubtitle")}</p>
        </div>
        <div className="actions">
          <form className="inline-form">
            <input type="hidden" name="status" value={status} />
            <input type="text" name="q" defaultValue={q} placeholder={`${L("colNumber")} / ${L("colClient")}`} />
          </form>
          <Link href="/facturation/factures/nouvelle" className="btn btn-gold">
            <Icon name="plus" size={15} /> {L("navNewInvoice")}
          </Link>
        </div>
      </div>
      <div className="tabs">
        {FILTERS.map((f) => (
          <Link key={f.key} href={`/facturation/factures?status=${f.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`tab${status === f.key ? " on" : ""}`}>
            {L(f.label)}
          </Link>
        ))}
      </div>
      <div className="panel">
        <InvoiceTable rows={rows} locale={locale} emptyLabel={L("noInvoices")} />
        {rows.length > 0 && (
          <div className="panel-body" style={{ display: "flex", justifyContent: "flex-end", gap: 24, borderTop: "1px solid var(--color-border)", fontSize: "0.84rem" }}>
            <span>{L("colTtc")} : <strong>{money(totalTtc, "MAD", locale)}</strong></span>
            <span>{L("colBalance")} : <strong>{money(totalBalance, "MAD", locale)}</strong></span>
          </div>
        )}
      </div>
    </div>
  );
}
