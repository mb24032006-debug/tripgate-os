import Link from "next/link";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { roleAtLeast } from "@/lib/auth";
import { DOC_FOLDERS } from "@/lib/modules";
import DocTable from "./DocTable";
import { Icon } from "../ModuleIcons";

export const dynamic = "force-dynamic";

const ACCENTS = ["239, 125, 108", "110, 168, 255", "176, 140, 255", "95, 201, 214", "245, 160, 80", "87, 211, 154", "226, 194, 98", "240, 120, 170"];

export default async function DocumentsHome({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const staff = await requireStaffPage("agent");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const { q = "" } = await searchParams;
  const now = new Date();
  const in60 = new Date(now.getTime() + 60 * 86_400_000);
  const docs = await prisma.companyDocument.findMany({ orderBy: { createdAt: "desc" } });
  const expired = docs.filter((d) => d.expiresAt && d.expiresAt < now);
  const toRenew = docs.filter((d) => d.expiresAt && d.expiresAt >= now && d.expiresAt <= in60);
  const alerts = [...expired, ...toRenew].sort((a, b) => a.expiresAt!.getTime() - b.expiresAt!.getTime());
  const results = q
    ? docs.filter((d) => [d.title, d.reference, d.description].some((s) => s?.toLowerCase().includes(q.toLowerCase())))
    : null;
  const canEdit = roleAtLeast(staff.role, "manager");

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modDocuments")}</div>
          <h1>{L("documentsTitle")}</h1>
          <p className="muted">{L("documentsSubtitle")}</p>
        </div>
        <form className="actions inline-form">
          <input type="text" name="q" defaultValue={q} placeholder={L("searchDocs")} />
          <button className="btn btn-sm" type="submit"><Icon name="list" size={14} /></button>
        </form>
      </div>

      {results ? (
        <div className="panel">
          <div className="panel-head"><h2>« {q} » · {results.length}</h2><Link className="link" href="/documents">✕</Link></div>
          <DocTable docs={results} locale={locale} showFolder canEdit={canEdit} />
        </div>
      ) : (
        <>
          <div className="kpi-grid">
            <div className="kpi-card accent-gold"><div className="kc-label">{L("kpiDocsTotal")}</div><div className="kc-value">{docs.length}</div></div>
            <Link href="/documents/notes" className="kpi-card accent-blue"><div className="kc-label">{L("kpiDocsNotes")}</div><div className="kc-value">{docs.filter((d) => d.folder === "notes").length}</div></Link>
            <div className="kpi-card accent-orange"><div className="kc-label">{L("kpiDocsRenew")}</div><div className="kc-value">{toRenew.length}</div></div>
            <div className="kpi-card accent-red"><div className="kc-label">{L("kpiDocsExpired")}</div><div className="kc-value">{expired.length}</div></div>
          </div>
          <div className="folder-grid">
            {DOC_FOLDERS.map((f, i) => {
              const inFolder = docs.filter((d) => d.folder === f);
              const renew = inFolder.filter((d) => d.expiresAt && d.expiresAt <= in60).length;
              return (
                <Link key={f} href={`/documents/${f}`} className="folder-card" style={{ ["--accent" as string]: ACCENTS[i] }}>
                  <div className="fc-title"><Icon name="folder" size={18} />{L(`folder_${f}`)}</div>
                  <div className="fc-desc">{L(`folder_${f}Desc`)}</div>
                  <div className="fc-chips">
                    <span className="chip">{L("chipDocs", { n: inFolder.length })}</span>
                    {renew > 0 && <span className="chip warn">⚠ {L("chipToRenew", { n: renew })}</span>}
                  </div>
                </Link>
              );
            })}
          </div>
          <div className="panel">
            <div className="panel-head"><h2>⚠ {L("toRenewHeading")}</h2></div>
            {alerts.length === 0 ? <div className="empty">{L("noRenewals")}</div> : <DocTable docs={alerts} locale={locale} showFolder canEdit={canEdit} />}
          </div>
          <div className="panel">
            <div className="panel-head"><h2>{L("recentDocs")}</h2></div>
            <DocTable docs={docs.slice(0, 8)} locale={locale} showFolder canEdit={canEdit} />
          </div>
        </>
      )}
    </div>
  );
}
