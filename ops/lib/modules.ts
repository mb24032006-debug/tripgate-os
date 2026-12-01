import { cache } from "react";
import { prisma } from "./db";
import { roleAtLeast, type Role } from "./auth";
import type { EnabledModules } from "./settings";
import type { Locale } from "./i18n";
import { t } from "./i18n";
import { tx, MONTHS } from "./i18n-erp";
import type { IconName } from "@/app/(staff)/ModuleIcons";

// The module registry behind both the launcher (home tiles) and the module-aware sidebar: one list
// of modules, each owning a set of URL prefixes and its own sidebar sections — the Compliance
// Expert layout, applied to TripGate. Built on the server (labels, role and module-flag gating,
// live counts) and handed to the client sidebar as plain data.

export type NavItem = { href: string; label: string; icon: IconName; count?: number; alert?: boolean; exact?: boolean };
export type NavSection = { title: string; items: NavItem[] };
export type ModuleDef = {
  key: string;
  title: string;
  desc: string;
  href: string;
  icon: IconName;
  accent: string; // "r, g, b" — tints the tile's corner glow
  match: string[];
  sections: NavSection[];
  badge: { text: string; alert?: boolean };
};

export type NavCounts = Awaited<ReturnType<typeof loadNavCounts>>;

// cache(): the layout (sidebar) and the launcher page both read these within one request.
export const loadNavCounts = cache(async () => {
  const now = new Date();
  const year = now.getFullYear();
  const in60 = new Date(now.getTime() + 60 * 86_400_000);
  const in30 = new Date(now.getTime() + 30 * 86_400_000);
  const yearStart = new Date(year - 1, 0, 1);

  const [trips, openQuotes, bookings, newLeads, customers, notificationsUnread, openTickets, articles] = await Promise.all([
    prisma.trip.count({ where: { archivedAt: null } }),
    prisma.quote.count({ where: { status: { in: ["draft", "sent"] }, trip: { archivedAt: null } } }),
    prisma.booking.count(),
    prisma.lead.count({ where: { qualificationStatus: "new", trip: { archivedAt: null } } }),
    prisma.customer.count({ where: { archivedAt: null } }),
    prisma.notification.count({ where: { isRead: false } }),
    prisma.supportTicket.count({ where: { status: { notIn: ["resolved", "closed"] }, trip: { archivedAt: null } } }),
    prisma.knowledgeArticle.count(),
  ]);

  // Back-office counts are read separately and fail soft: if the back-office migration hasn't been
  // applied to this database yet, the travel engine keeps working and the back-office tiles are
  // simply hidden (backofficeReady=false) instead of every page crashing on a missing table.
  const backoffice = await Promise.all([
    prisma.invoice.count({ where: { kind: "invoice" } }),
    prisma.invoice.count({ where: { kind: "credit_note" } }),
    prisma.invoicePayment.count(),
    prisma.invoice.count({ where: { kind: "invoice", status: "issued", dueDate: { lt: now } } }),
    prisma.invoice.count({ where: { kind: "invoice", status: "draft" } }),
    prisma.accountingEntry.findMany({ where: { date: { gte: yearStart } }, select: { date: true } }),
    prisma.invoice.findMany({ where: { kind: { in: ["invoice", "credit_note"] }, issueDate: { gte: yearStart }, status: { notIn: ["draft", "cancelled"] } }, select: { issueDate: true } }),
    prisma.employee.count({ where: { status: "active" } }),
    prisma.employee.count({ where: { status: "active", contractEnd: { not: null } } }),
    prisma.leaveRequest.count({ where: { status: "pending" } }),
    prisma.employee.count({ where: { status: "active", contractEnd: { gte: now, lte: in30 } } }),
    prisma.payslip.count({ where: { period: `${year}-${String(now.getMonth() + 1).padStart(2, "0")}` } }),
    prisma.companyDocument.groupBy({ by: ["folder"], _count: { _all: true } }),
    prisma.companyDocument.count({ where: { expiresAt: { lte: in60 } } }),
    // "À traiter": issued purchase orders / delivery notes not yet turned into the next document.
    prisma.invoice.count({ where: { kind: "purchase_order", status: "issued" } }),
    prisma.invoice.count({ where: { kind: "delivery_note", status: "issued" } }),
    prisma.customer.count({ where: { archivedAt: null, OR: [{ clientType: { not: null } }, { invoices: { some: {} } }] } }),
  ]).catch((e) => {
    console.error("Back-office tables unavailable — has the back-office migration been applied?", e);
    return null;
  });
  const [
    invoices, creditNotes, receipts, overdueInvoices, draftInvoices,
    entriesByDate, invoicesByDate,
    employees, contracts, pendingLeave, endingContracts,
    payslipsThisMonth,
    docsByFolder, docsAlert,
    openPurchaseOrders, openDeliveryNotes, billingClients,
  ] = backoffice ?? [0, 0, 0, 0, 0, [], [], 0, 0, 0, 0, 0, [], 0, 0, 0, 0];

  const byMonth: Record<string, number> = {};
  const bump = (d: Date) => {
    const k = `${d.getFullYear()}-${d.getMonth() + 1}`;
    byMonth[k] = (byMonth[k] ?? 0) + 1;
  };
  entriesByDate.forEach((e) => bump(e.date));
  invoicesByDate.forEach((i) => bump(i.issueDate));

  return {
    backofficeReady: backoffice !== null,
    trips, openQuotes, bookings, newLeads, customers, notificationsUnread,
    invoices, creditNotes, receipts, overdueInvoices, draftInvoices,
    openPurchaseOrders, openDeliveryNotes, billingClients,
    accountingByMonth: byMonth,
    employees, contracts, pendingLeave, endingContracts,
    payslipsThisMonth,
    docsByFolder: Object.fromEntries(docsByFolder.map((d) => [d.folder, d._count._all])) as Record<string, number>,
    docsAlert,
    openTickets, articles,
  };
});

export const DOC_FOLDERS = ["notes", "admin", "contracts", "hr", "tax", "quality", "mail", "minutes"] as const;
export type DocFolder = (typeof DOC_FOLDERS)[number];

export const TDB_TABS = [
  { slug: "", key: "navView360", icon: "target" },
  { slug: "ventes", key: "navTdbSales", icon: "chart" },
  { slug: "factures", key: "navTdbInvoices", icon: "receipt" },
  { slug: "performances", key: "navTdbPerformance", icon: "pulse" },
  { slug: "rh", key: "navTdbHr", icon: "users" },
] as const;

export function buildModules(locale: Locale, role: string, enabledRaw: EnabledModules, c: NavCounts): ModuleDef[] {
  const can = (min: Role) => roleAtLeast(role, min);
  const ready = c.backofficeReady;
  const enabled: EnabledModules = {
    ...enabledRaw,
    invoicing: ready && enabledRaw.invoicing,
    accounting: ready && enabledRaw.accounting,
    hr: ready && enabledRaw.hr,
    payroll: ready && enabledRaw.payroll,
    companyDocuments: ready && enabledRaw.companyDocuments,
    dashboards: ready && enabledRaw.dashboards,
  };
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const live = { text: `● ${L("live")}` };
  const year = new Date().getFullYear();
  const mods: (ModuleDef | false)[] = [
    {
      key: "voyages",
      title: L("modVoyages"),
      desc: L("modVoyagesDesc"),
      href: "/voyages",
      icon: "plane",
      accent: "226, 194, 98",
      match: ["/voyages", "/trips", "/quotes", "/bookings", "/products", "/providers", "/archive", "/payments"],
      badge: c.trips ? { text: `${c.trips} ${L("navTrips").toLowerCase()}` } : live,
      sections: [
        { title: L("navPilotage"), items: [{ href: "/voyages", label: L("navDashboard"), icon: "chart", exact: true }] },
        {
          title: L("navSales"),
          items: [
            { href: "/trips", label: L("navTrips"), icon: "plane", count: c.trips },
            ...(enabled.quotes ? [{ href: "/quotes", label: L("navQuotes"), icon: "file" as IconName, count: c.openQuotes }] : []),
            ...(enabled.bookings ? [{ href: "/bookings", label: L("navBookings"), icon: "calendar" as IconName, count: c.bookings }] : []),
            ...(enabled.payments && can("manager") ? [{ href: "/payments", label: L("navPayments"), icon: "coins" as IconName }] : []),
          ],
        },
        {
          title: L("navCatalog"),
          items: [
            { href: "/products", label: L("navProducts"), icon: "box" },
            { href: "/providers", label: L("navProviders"), icon: "building" },
          ],
        },
        { title: L("navFollowUp"), items: [{ href: "/archive", label: L("navArchive"), icon: "archive" }] },
      ],
    },
    {
      key: "crm",
      title: L("modCrm"),
      desc: L("modCrmDesc"),
      href: "/customers",
      icon: "users",
      accent: "240, 120, 170",
      match: ["/customers", "/leads", "/notifications", "/search"],
      badge: c.newLeads ? { text: `${c.newLeads} leads`, alert: true } : live,
      sections: [
        {
          title: L("modCrm"),
          items: [
            { href: "/customers", label: L("navCustomers"), icon: "users", count: c.customers },
            ...(enabled.leads ? [{ href: "/leads", label: L("navLeads"), icon: "inbox" as IconName, count: c.newLeads, alert: c.newLeads > 0 }] : []),
            { href: "/notifications", label: L("navNotifications"), icon: "bell", count: c.notificationsUnread },
          ],
        },
      ],
    },
    enabled.invoicing && can("manager") && {
      key: "facturation",
      title: L("modFacturation"),
      desc: L("modFacturationDesc"),
      href: "/facturation",
      icon: "receipt",
      accent: "239, 125, 108",
      match: ["/facturation"],
      badge: c.overdueInvoices ? { text: `${c.overdueInvoices} ${L("invStatus_overdue").toLowerCase()}`, alert: true } : live,
      sections: [
        { title: L("modFacturation"), items: [{ href: "/facturation", label: L("navDashboard"), icon: "chart", exact: true }] },
        {
          title: L("navCreate"),
          items: [
            { href: "/facturation/factures/nouvelle", label: L("navNewInvoice"), icon: "plus" },
            { href: "/facturation/bons-de-commande/nouveau", label: L("navPurchaseOrder"), icon: "cart" },
            { href: "/facturation/bons-de-livraison/nouveau", label: L("navDeliveryNote"), icon: "box" },
            ...(enabled.quotes ? [{ href: "/quotes", label: L("navQuotes"), icon: "file" as IconName }] : []),
          ],
        },
        {
          title: L("navClientsSection"),
          items: [
            { href: "/facturation/clients/nouveau", label: L("navNewClient"), icon: "user" },
            { href: "/facturation/clients", label: L("navBillingClients"), icon: "users", count: c.billingClients },
          ],
        },
        {
          title: L("navFollowUp"),
          items: [
            { href: "/facturation/factures", label: L("navInvoices"), icon: "receipt", count: c.invoices, alert: c.overdueInvoices > 0 },
            { href: "/facturation/bons-de-commande", label: L("navPurchaseOrders"), icon: "cart", count: c.openPurchaseOrders },
            { href: "/facturation/bons-de-livraison", label: L("navDeliveryNotes"), icon: "box", count: c.openDeliveryNotes },
            { href: "/facturation/avoirs", label: L("navCreditNotes"), icon: "undo", count: c.creditNotes },
            { href: "/facturation/reglements", label: L("navReceipts"), icon: "coins", count: c.receipts },
          ],
        },
      ],
    },
    enabled.accounting && can("manager") && {
      key: "comptabilite",
      title: L("modCompta"),
      desc: L("modComptaDesc"),
      href: "/comptabilite",
      icon: "calculator",
      accent: "95, 201, 214",
      match: ["/comptabilite"],
      badge: { text: `${MONTHS[locale][new Date().getMonth()]} ${year}` },
      sections: [
        {
          // "{year}" is filled in by the sidebar from the year being viewed (see NavLinks).
          title: L("navAccountingFolder", { year: "{year}" }),
          items: MONTHS[locale].map((m, i) => ({
            href: `/comptabilite/{year}/${i + 1}`,
            label: m,
            icon: "folder" as IconName,
          })),
        },
      ],
    },
    enabled.hr && can("manager") && {
      key: "rh",
      title: L("modRh"),
      desc: L("modRhDesc"),
      href: "/rh",
      icon: "idcard",
      accent: "110, 168, 255",
      match: ["/rh"],
      badge: c.pendingLeave ? { text: `${c.pendingLeave} ${L("leaveStatus_pending").toLowerCase()}`, alert: true } : live,
      sections: [
        { title: L("modRh"), items: [{ href: "/rh", label: L("navDashboard"), icon: "chart", exact: true }] },
        {
          title: L("navStaff"),
          items: [
            { href: "/rh/salaries", label: L("navEmployees"), icon: "users", count: c.employees },
            { href: "/rh/salaries/nouveau", label: L("navNewEmployee"), icon: "plus" },
            { href: "/rh/contrats", label: L("navContracts"), icon: "file", count: c.contracts, alert: c.endingContracts > 0 },
          ],
        },
        {
          title: L("navLeave"),
          items: [{ href: "/rh/conges", label: L("navLeaveRequests"), icon: "calendar", count: c.pendingLeave, alert: c.pendingLeave > 0 }],
        },
      ],
    },
    enabled.payroll && can("administrator") && {
      key: "paie",
      title: L("modPaie"),
      desc: L("modPaieDesc"),
      href: "/paie",
      icon: "wallet",
      accent: "245, 160, 80",
      match: ["/paie"],
      badge: live,
      sections: [
        {
          title: L("navPayroll"),
          items: [
            { href: "/paie", label: L("navDashboard"), icon: "chart", exact: true },
            { href: "/paie/bulletins", label: L("navPayslips"), icon: "file", count: c.payslipsThisMonth },
            { href: "/paie/parametres", label: L("navPayrollSettings"), icon: "gear" },
          ],
        },
      ],
    },
    enabled.companyDocuments && {
      key: "documents",
      title: L("modDocuments"),
      desc: L("modDocumentsDesc"),
      href: "/documents",
      icon: "folder",
      accent: "176, 140, 255",
      match: ["/documents"],
      badge: c.docsAlert ? { text: L("chipToRenew", { n: c.docsAlert }), alert: true } : live,
      sections: [
        { title: L("modDocuments"), items: [{ href: "/documents", label: L("navDashboard"), icon: "chart", exact: true }] },
        {
          title: L("navFiling"),
          items: DOC_FOLDERS.map((f) => ({
            href: `/documents/${f}`,
            label: L(`folder_${f}`),
            icon: "folder" as IconName,
            count: c.docsByFolder[f] ?? 0,
          })),
        },
      ],
    },
    enabled.dashboards && can("manager") && {
      key: "tdb",
      title: L("modTdb"),
      desc: L("modTdbDesc"),
      href: "/tableaux-de-bord",
      icon: "chart",
      accent: "87, 211, 154",
      match: ["/tableaux-de-bord"],
      badge: live,
      sections: [
        {
          title: L("modTdb"),
          items: TDB_TABS.map((tab) => ({
            href: `/tableaux-de-bord${tab.slug ? `/${tab.slug}` : ""}`,
            label: L(tab.key),
            icon: tab.icon as IconName,
            exact: true,
          })),
        },
      ],
    },
    enabled.support && can("manager") && {
      key: "support",
      title: L("modSupport"),
      desc: L("modSupportDesc"),
      href: "/support",
      icon: "lifebuoy",
      accent: "95, 201, 214",
      match: ["/support"],
      badge: c.openTickets ? { text: `${c.openTickets} ${t(locale, "support").toLowerCase()}`, alert: true } : live,
      sections: [{ title: L("modSupport"), items: [{ href: "/support", label: L("navTickets"), icon: "lifebuoy", count: c.openTickets }] }],
    },
    enabled.knowledgeBase && {
      key: "kb",
      title: L("modKb"),
      desc: L("modKbDesc"),
      href: "/knowledge",
      icon: "book",
      accent: "226, 194, 98",
      match: ["/knowledge"],
      badge: live,
      sections: [{ title: L("modKb"), items: [{ href: "/knowledge", label: L("navArticles"), icon: "book", count: c.articles }] }],
    },
  ];
  return mods.filter((m): m is ModuleDef => Boolean(m));
}
