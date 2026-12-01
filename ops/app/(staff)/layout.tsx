import { getSettings } from "@/lib/settings";
import { getLocale, statusLabel, t } from "@/lib/i18n";
import { getTheme } from "@/lib/theme";
import { prisma } from "@/lib/db";
import { describeNotification } from "@/lib/notifications";
import { requireStaffPage } from "@/lib/session";
import { roleAtLeast } from "@/lib/auth";
import { logout } from "../login/actions";
import LocaleSwitcher from "./LocaleSwitcher";
import ThemeToggle from "./ThemeToggle";
import NavLinks from "./NavLinks";
import NotificationBell from "./NotificationBell";
import Link from "next/link";
import { buildModules, loadNavCounts } from "@/lib/modules";
import { tx, type ErpKey } from "@/lib/i18n-erp";
import { SearchIcon } from "./icons";

// The staff app shell (module-aware sidebar, topbar search, locale switcher, mobile nav toggle) — everything
// under this route group inherits it; app/quotes/[id]/view (outside the group) does not. Also
// where sign-in is actually enforced for the whole shell: no session -> /login, before anything
// below renders. Individual Server Actions still check their own role requirement independently
// (see lib/session.ts's requireRole comment on why this layout check alone isn't enough).
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaffPage("agent");
  const { operatingModel, enabledModules } = await getSettings();
  const locale = await getLocale();
  const theme = await getTheme();
  const [unreadCount, recentNotifications] = await Promise.all([
    prisma.notification.count({ where: { isRead: false } }),
    prisma.notification.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
  ]);
  const notificationItems = recentNotifications.map((n) => ({
    id: n.id,
    message: describeNotification(locale, n),
    link: n.link,
    isRead: n.isRead,
  }));

  const counts = await loadNavCounts();
  const modules = buildModules(locale, staff.role, enabledModules, counts);
  const options = [
    { href: "/settings", label: tx(locale, "settings"), icon: "gear" as const },
    ...(roleAtLeast(staff.role, "administrator") ? [{ href: "/staff", label: tx(locale, "team"), icon: "shield" as const }] : []),
    { href: "/help", label: tx(locale, "help"), icon: "help" as const },
  ];

  return (
    <>
      {/* CSS-only mobile nav toggle — see globals.css's `#nav-toggle:checked ~ .app-shell` rule.
          Must be a sibling of .app-shell, not nested inside it, for that selector to work. */}
      <input type="checkbox" id="nav-toggle" style={{ display: "none" }} />
      <div className="app-shell" style={{ display: "flex", minHeight: "100vh" }}>
        <aside
          className="sidebar"
          style={{
            width: "var(--sidebar-width)",
            flex: "0 0 var(--sidebar-width)",
            background: "var(--color-primary-blue-deep)",
            color: "#fff",
            padding: "18px 0 14px",
            height: "100vh",
            overflowY: "auto",
          }}
        >
          <Link href="/" className="sidebar-brand">
            <img src="/brand/tripgate-logo-gold.png" alt="TripGate" />
            <span className="tagline">Orchestration OS</span>
          </Link>
          <NavLinks
            modules={modules}
            homeLabel={tx(locale, "home")}
            modulesLabel={tx(locale, "modulesSection")}
            optionsLabel={tx(locale, "optionsSection")}
            options={options}
            accountingCounts={counts.accountingByMonth}
          />
          <div className="sidebar-user">
            <div style={{ fontWeight: 700 }}>{staff.name}</div>
            <div className="role">{staff.jobTitle ?? tx(locale, `role_${staff.role}` as ErpKey)}</div>
          </div>
        </aside>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            className="topbar-row"
            style={{
              minHeight: 54,
              borderBottom: "1px solid var(--color-border)",
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "10px 24px",
              background: "var(--surface)",
            }}
          >
            <label htmlFor="nav-toggle" className="nav-toggle-label" aria-label={t(locale, "menuLabel")}>☰</label>
            <form action="/search" className="search-box">
              <SearchIcon size={15} />
              <input type="text" name="q" placeholder={t(locale, "searchPlaceholder")} />
            </form>
            <span className="model-pill">
              {t(locale, "operatingModel")}: {statusLabel(locale, operatingModel)}
            </span>
            <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
              <NotificationBell
                unreadCount={unreadCount}
                items={notificationItems}
                labels={{
                  title: t(locale, "notificationsTitle"),
                  empty: t(locale, "notificationsEmpty"),
                  markAllRead: t(locale, "markAllReadButton"),
                  viewAll: t(locale, "viewAllNotificationsLink"),
                }}
              />
              <ThemeToggle theme={theme} label={t(locale, theme === "dark" ? "themeToggleToLight" : "themeToggleToDark")} />
              <LocaleSwitcher locale={locale} />
              <form action={logout}>
                <button type="submit" className="btn" style={{ fontSize: "0.76rem" }}>{t(locale, "logoutButton")}</button>
              </form>
            </div>
          </div>
          <main style={{ padding: 24 }}>{children}</main>
        </div>
      </div>
    </>
  );
}
