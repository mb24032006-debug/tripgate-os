import Link from "next/link";
import { getLocale } from "@/lib/i18n";
import { tx } from "@/lib/i18n-erp";
import { getSettings } from "@/lib/settings";
import { requireStaffPage } from "@/lib/session";
import { buildModules, loadNavCounts } from "@/lib/modules";
import { Icon } from "./ModuleIcons";

export const dynamic = "force-dynamic";

// The launcher — every module as a business card, the same navy-and-gold language as the agency's
// printed cards. Each tile carries one live signal (overdue invoices, leave to approve…), and the
// panel underneath gathers today's signals from every module in one list.
export default async function Launcher() {
  const staff = await requireStaffPage("agent");
  const locale = await getLocale();
  const { enabledModules } = await getSettings();
  const counts = await loadNavCounts();
  const modules = buildModules(locale, staff.role, enabledModules, counts);
  const has = (key: string) => modules.some((m) => m.key === key);

  const now = new Date();
  const greeting = tx(locale, now.getHours() < 12 ? "greetingMorning" : now.getHours() < 18 ? "greetingAfternoon" : "greetingEvening");
  const dateStr = now.toLocaleDateString(locale === "fr" ? "fr-FR" : "en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const firstName = staff.name.split(" ")[0];

  const signals: { text: string; href: string; tone: "warn" | "danger" }[] = [];
  if (has("facturation") && counts.overdueInvoices)
    signals.push({ text: `${counts.overdueInvoices} ${tx(locale, "navInvoices").toLowerCase()} · ${tx(locale, "invStatus_overdue").toLowerCase()}`, href: "/facturation/factures?status=overdue", tone: "danger" });
  if (has("facturation") && counts.draftInvoices)
    signals.push({ text: `${counts.draftInvoices} ${tx(locale, "kpiDrafts").toLowerCase()} — ${tx(locale, "kpiDraftsSub")}`, href: "/facturation/factures?status=draft", tone: "warn" });
  if (has("rh") && counts.pendingLeave) signals.push({ text: tx(locale, "sigLeave", { n: counts.pendingLeave }), href: "/rh/conges", tone: "warn" });
  if (has("rh") && counts.endingContracts) signals.push({ text: tx(locale, "sigContracts", { n: counts.endingContracts }), href: "/rh/contrats", tone: "danger" });
  if (has("documents") && counts.docsAlert) signals.push({ text: tx(locale, "sigDocs", { n: counts.docsAlert }), href: "/documents", tone: "warn" });
  if (counts.newLeads) signals.push({ text: `${counts.newLeads} ${tx(locale, "navLeads").toLowerCase()} — ${tx(locale, "leaveStatus_pending").toLowerCase()}`, href: "/leads", tone: "warn" });
  if (has("support") && counts.openTickets) signals.push({ text: `${counts.openTickets} ${tx(locale, "navTickets").toLowerCase()}`, href: "/support", tone: "warn" });

  return (
    <div>
      <div className="launcher-hero">
        <div className="eyebrow">
          {greeting}, {firstName} · {dateStr}
        </div>
        <h1>{tx(locale, "platformTitle")}</h1>
        <div className="gold-divider narrow">
          <span />
        </div>
        <p className="muted">{tx(locale, "platformSubtitle")}</p>
      </div>

      <div className="module-grid">
        {modules.map((m, i) => (
          <Link
            key={m.key}
            href={m.href}
            className={`module-card fade-in fade-in-${Math.min(6, i + 1)}`}
            style={{ ["--accent" as string]: m.accent }}
          >
            <div className="mc-top">
              <span className="mc-icon">
                <Icon name={m.icon} size={22} />
              </span>
              <span className={`mc-badge${m.badge.alert ? " alert" : ""}`}>{m.badge.text}</span>
            </div>
            <div className="mc-title">{m.title}</div>
            <div className="mc-rule" />
            <div className="mc-desc">{m.desc}</div>
          </Link>
        ))}
      </div>

      <div className="panel" style={{ maxWidth: 860, margin: "0 auto 18px" }}>
        <div className="panel-head">
          <h2>{tx(locale, "todayHeading")}</h2>
          <span className="eyebrow">TripGate</span>
        </div>
        <div className="panel-body">
          {signals.length === 0 ? (
            <div className="alert-list">
              <div className="alert-item">
                <span className="dot" />
                {tx(locale, "allClear")}
              </div>
            </div>
          ) : (
            <div className="alert-list">
              {signals.map((s) => (
                <Link key={s.href + s.text} href={s.href} className={`alert-item ${s.tone}`}>
                  <span className="dot" />
                  <span style={{ flex: 1 }}>{s.text}</span>
                  <span className="link">{tx(locale, "open")} →</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
