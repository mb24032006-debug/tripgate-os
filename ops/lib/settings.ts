import { prisma } from "./db";

export type EnabledModules = {
  leads: boolean;
  quotes: boolean;
  support: boolean;
  bookings: boolean;
  documents: boolean;
  payments: boolean;
  knowledgeBase: boolean;
  availability: boolean;
  customerPortal: boolean;
  // Back-office modules (module launcher). Absent from rows saved before they existed — read as ON,
  // since they're built and usable, unlike the travel-engine flags above which started switched off.
  invoicing: boolean;
  accounting: boolean;
  hr: boolean;
  payroll: boolean;
  companyDocuments: boolean;
  dashboards: boolean;
};

export const BACKOFFICE_MODULE_KEYS = ["invoicing", "accounting", "hr", "payroll", "companyDocuments", "dashboards"] as const;
const BACKOFFICE_DEFAULTS = Object.fromEntries(BACKOFFICE_MODULE_KEYS.map((k) => [k, true])) as Pick<
  EnabledModules,
  (typeof BACKOFFICE_MODULE_KEYS)[number]
>;

// "Build the entire architecture now, activate features progressively" (founder's direction,
// architecture/01_TARGET_ARCHITECTURE.md) — this is the single row that decides what's visible in
// the nav. Every table behind a disabled module still exists; only the UI surface is gated.
export async function getSettings() {
  const row = await prisma.organizationSettings.findFirst();
  const enabledModules: EnabledModules = row
    ? { ...BACKOFFICE_DEFAULTS, ...JSON.parse(row.enabledModules) }
    : {
        ...BACKOFFICE_DEFAULTS,
        leads: true,
        quotes: true,
        support: true,
        bookings: false,
        documents: false,
        payments: false,
        knowledgeBase: true,
        availability: false,
        customerPortal: false,
      };
  return {
    operatingModel: row?.operatingModel ?? "intermediary",
    enabledModules,
  };
}
