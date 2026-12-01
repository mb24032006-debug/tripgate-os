import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx, type ErpKey } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { CLIENT_TYPES, ICE_EXPECTED, loadInvoiceLedger } from "@/lib/invoicing";
import { moneyByCurrency } from "@/lib/format";
import { Icon } from "../../ModuleIcons";

export const dynamic = "force-dynamic";

// Billing customers: everyone with a billing profile or at least one document — travel leads
// that were never invoiced stay in the CRM list only.
export default async function BillingClientsPage({ searchParams }: { searchParams: Promise<{ type?: string; q?: string }> }) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: ErpKey) => tx(locale, k);
  const { type = "all", q = "" } = await searchParams;

  const base: Prisma.CustomerWhereInput = {
    archivedAt: null,
    OR: [{ clientType: { not: null } }, { invoices: { some: {} } }],
  };
  const [clients, typeCounts] = await Promise.all([
    prisma.customer.findMany({
      where: {
        AND: [
          base,
          ...(type !== "all" ? [{ clientType: type }] : []),
          ...(q ? [{ OR: [{ name: { contains: q, mode: "insensitive" as const } }, { ice: { contains: q.replace(/\s/g, "") } }] }] : []),
        ],
      },
      orderBy: { name: "asc" },
    }),
    prisma.customer.groupBy({ by: ["clientType"], where: base, _count: { _all: true } }),
  ]);
  const countOf = (k: string) => typeCounts.find((g) => g.clientType === k)?._count._all ?? 0;
  const total = typeCounts.reduce((s, g) => s + g._count._all, 0);

  const ledger = clients.length
    ? await loadInvoiceLedger({ kind: "invoice", customerId: { in: clients.map((c) => c.id) }, status: { in: ["issued", "paid"] } })
    : [];
  const byClient = new Map<string, typeof ledger>();
  for (const inv of ledger) byClient.set(inv.customerId, [...(byClient.get(inv.customerId) ?? []), inv]);

  const href = (t: string) => `/facturation/clients?type=${t}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modFacturation")}</div>
          <h1>{L("clientsTitle")}</h1>
          <p className="muted">{L("clientsSubtitle")}</p>
        </div>
        <div className="actions">
          <form className="inline-form">
            <input type="hidden" name="type" value={type} />
            <input type="text" name="q" defaultValue={q} placeholder={`${L("clientName")} / ICE`} aria-label={L("searchClient")} />
          </form>
          <Link href="/facturation/clients/nouveau" className="btn btn-gold">
            <Icon name="plus" size={15} /> {L("navNewClient")}
          </Link>
        </div>
      </div>

      <div className="tabs">
        <Link href={href("all")} className={`tab${type === "all" ? " on" : ""}`}>
          {L("allClients")} · {total}
        </Link>
        {CLIENT_TYPES.filter((k) => countOf(k) > 0 || type === k).map((k) => (
          <Link key={k} href={href(k)} className={`tab${type === k ? " on" : ""}`}>
            {L(`clientType_${k}` as ErpKey)} · {countOf(k)}
          </Link>
        ))}
      </div>

      <div className="panel">
        {clients.length === 0 ? (
          <div className="empty">
            {L("noClients")}{" "}
            <Link className="link" href="/facturation/clients/nouveau">{L("navNewClient")} →</Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{L("colClient")}</th>
                  <th>{L("colType")}</th>
                  <th>{L("colIce")}</th>
                  <th>{L("vatLabel")}</th>
                  <th>{L("colTerms")}</th>
                  <th>{L("currency")}</th>
                  <th className="num">{L("colInvoiced")}</th>
                  <th className="num">{L("colOutstanding")}</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => {
                  const invs = byClient.get(c.id) ?? [];
                  const iceMissing = !c.ice && ICE_EXPECTED.has(c.clientType ?? "");
                  return (
                    <tr key={c.id}>
                      <td style={{ fontWeight: 700 }}>
                        <Link className="link" href={`/facturation/clients/${c.id}`}>{c.name}</Link>
                      </td>
                      <td>{c.clientType ? <span className="badge">{L(`clientType_${c.clientType}` as ErpKey)}</span> : <span className="muted">—</span>}</td>
                      <td className="muted" style={{ fontVariantNumeric: "tabular-nums" }}>
                        {c.ice ?? (iceMissing ? <span className="badge warn">{L("iceMissing")}</span> : "—")}
                      </td>
                      <td>{c.vatApplicable ? L("yes") : <span className="badge int">{L("no")}</span>}</td>
                      <td className="muted">{c.paymentTerms ? L(`term_${c.paymentTerms}` as ErpKey) : "—"}</td>
                      <td className="muted">{c.currency ?? "MAD"}</td>
                      <td className="num">{moneyByCurrency(invs.map((i) => ({ currency: i.currency, minor: i.totalTtcMinor - i.creditedMinor })), locale)}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{moneyByCurrency(invs.map((i) => ({ currency: i.currency, minor: i.balanceMinor })), locale)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
