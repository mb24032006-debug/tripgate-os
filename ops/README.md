# TripGate OS

The internal Trip Engine — Lead → Requirements → Travel products → Pricing → Quote → Booking →
Documents → Payments → Support. Design rationale lives in `../architecture/01_TARGET_ARCHITECTURE.md`;
the evidence it's grounded in lives in `../research/`.

## Standing invariant

**This app is permanently separate from the marketing site** (`TRIPG/TRIPG/Coding/site`, a static
export with zero server runtime). Do not merge them, do not add ops routes to the site, do not add
`output: "export"` here. The only integration point is the marketing site's lead-capture forms
POSTing into this app's future `/api/leads` endpoint — see `../research/10_WEBSITE_OS_INTEGRATION_BLUEPRINT.md`.

## Stack

Next.js (App Router, Server Actions — no separate API layer yet) + Prisma + Postgres, in every
environment including local dev (see "Getting started" — a real Postgres binary, no Docker/cloud
account required to start). Money is stored as `*Minor` integer cents throughout, and status fields
are plain strings rather than Prisma enums, on general portability principle rather than because of
any particular engine's limitations.

## Getting started

```bash
npm install
npm run pg:local:start    # in its own terminal — starts a real local Postgres, leave it running
                           # (see prisma/local-postgres.ts). First run also initialises + creates
                           # the database; data persists in .pgdata/ across restarts.

# in another terminal:
cp .env.example .env      # then fill in DATABASE_URL (the URL pg:local:start printed) and
                           # WEBSITE_INTAKE_SECRET (command to generate one is in the file)
npx prisma migrate dev    # creates the schema
npm run db:seed           # populates the 2 real Providers (TripGate, Moods Travel) and 43 real
                           # TravelProducts transcribed from the marketing site's content/*.ts —
                           # see prisma/seed.ts's own comments for exact source citations
BOOTSTRAP_ADMIN_PASSWORD=<pick one> npm run db:seed:admin   # creates the first Administrator login
npm run dev
```

Open http://localhost:3000.

### Production (Neon + Vercel)

Set `DATABASE_URL` (Neon's **pooled** connection string — the one with `-pooler` in the hostname),
`WEBSITE_INTAKE_SECRET`, and `WEBSITE_ORIGIN` as Vercel project environment variables (see
`.env.example` for what each one is) — this is what the deployed app itself uses.

For the one-off setup commands below, use Neon's **unpooled** connection string instead (no
`-pooler` in the hostname): pgbouncer's transaction-pooling mode can interfere with the schema
engine's advisory locks / prepared statements during DDL.

On Vercel, `npm run vercel-build` (picked up automatically) runs `prisma migrate deploy` before
`next build` over the direct connection: `DATABASE_URL_UNPOOLED` (set by Neon's Vercel
integration) or `DIRECT_URL` when present, otherwise `DATABASE_URL` with `-pooler` removed from
the host (`prisma/direct-url.mjs`). Just before, `prisma/release-stale-migrate-lock.mjs` frees
Prisma's migration lock if a killed build left it on a session idle for more than 2 minutes
(symptom: P1002 "timed out trying to acquire a postgres advisory lock"). A failed migration fails
the build, so the previous deployment keeps serving. To apply migrations by hand instead:

```bash
DATABASE_URL=<unpooled Neon URL> npx prisma migrate deploy   # creates the schema
DATABASE_URL=<unpooled Neon URL> npm run db:seed             # populates the product catalog
DATABASE_URL=<unpooled Neon URL> BOOTSTRAP_ADMIN_PASSWORD=<pick one> npm run db:seed:admin
```

The local-dev admin login does not exist in production — this is a separate database.

## What's built so far (Month-1 slice)

Dashboard, Products, Providers, Quote Builder (per-line net cost / selling price / margin — no
global markup slider, and currency mismatches between a quote and one of its lines are flagged
rather than silently blended), Lead Inbox (honestly empty — not wired to the site yet), Knowledge
Base (honestly empty — nothing migrated from `Knowledge/Omra_Hajj/partners.md` yet).

Bookings/Documents/Payments/Availability/Customer portal are modeled in `prisma/schema.prisma`
already (per the founder's "build the entire architecture now, activate features progressively"
direction) but gated off in the nav via `OrganizationSettings.enabledModules` until there's a real
booking/document/payment to put in them.

## Module launcher & back-office modules (Nov. 2026)

The home page (`/`) is now a module launcher modelled on the Compliance Expert demo, in TripGate's
navy-and-gold business-card style; the former dashboard moved to `/voyages`. Each module has its
own sidebar (`lib/modules.ts` is the single registry: routes, sections, role and module-flag
gating, live counts) and its own KPI dashboard.

| Module | Routes | Role | Flag |
|---|---|---|---|
| Voyages | `/voyages`, `/trips`, `/quotes`, `/bookings`, `/products`, `/providers`, `/archive` | Agent | — |
| CRM | `/customers`, `/leads`, `/notifications` | Agent | `leads` |
| Facturation | `/facturation/*` — billing clients, purchase orders, delivery notes, invoices, credit notes, payments, printable documents (`/print/facture/[id]`) | Manager | `invoicing` |
| Comptabilité | `/comptabilite/[year]/[month]/[folder]` — monthly accounting file | Manager | `accounting` |
| Gestion RH | `/rh/*` — employees, contracts, leave | Manager | `hr` |
| Paie | `/paie/*` — Moroccan payslips (CNSS, AMO, IR), editable rates | Administrator | `payroll` |
| Documents | `/documents/*` — company document register with renewal alerts | Agent (edit: Manager) | `companyDocuments` |
| Tableaux de bord | `/tableaux-de-bord/*` — 360°, sales, collections, performance, HR | Manager | `dashboards` |

- New tables come from `prisma/migrations/20261130120000_backoffice_modules` (additive only).
  Until it is applied, the back-office modules hide themselves and the travel engine keeps working.
- Invoices from a booking carry the accepted quote's lines and internal costs; the internal cost is
  never printed. VAT is either standard (on the price excl. VAT) or the travel-agency margin scheme
  (`lib/invoicing.ts`) — have the agency's accountant confirm which applies.
- Payroll rates (IR barème, CNSS, AMO, frais professionnels…) live in the `PayrollSettings` row,
  editable in Paie › Paramètres; `lib/payroll.ts` holds the defaults. Indicative calculation —
  payslips must be checked before payment.
- Strings for these modules live in `lib/i18n-erp.ts` (FR/EN), separate from `lib/i18n.ts`.

## Facturation — clients, bons de commande, bons de livraison

- **Clients** (`/facturation/clients`): the billing profile lives on the CRM `Customer` row (type,
  ICE, address, VAT yes/no, payment terms, currency, notes). Every new document copies it; a
  VAT-exempt client gets 0 % lines, and an invoice's due date follows from the payment terms
  (`dueDateFor` in `lib/invoicing.ts`).
- **Documents** share the `Invoice` table, told apart by `kind`: `invoice` (FA-), `credit_note`
  (AV-), `purchase_order` (BC-), `delivery_note` (BL-), each numbered per year at issue.
  BC → BL → Facture conversions copy the lines and set `sourceId`; the source shows "Transformé"
  until the derived document is deleted or cancelled.
- Only invoices and credit notes (`BILLING_KINDS`) count in receivables, accounting and
  dashboards. The printed delivery note shows no prices and carries signature boxes.
- Migration `20261201120000_billing_clients_documents` (additive) adds the billing columns to
  `Customer` and `paymentTerms` / `sourceId` to `Invoice`.

## Team accounts (Équipe & accès)

- Staff sign in with their **identifiant** (`prenom.nom`) or e-mail. E-mail is optional.
- Administrators create accounts in Équipe & accès (identifiant auto-generated from the name when
  left empty) and issue a **temporary password** ("Générer un mot de passe provisoire"), shown once
  through a 2-minute httpOnly flash cookie, never in a URL. The holder is sent to
  `/changer-mot-de-passe` at next sign-in and can't reach anything else until they choose their own.
- New accounts start with an unusable random password until a temporary one is issued.
- Access levels: Collaborateur (`agent`), Responsable (`manager`), Administrateur (`administrator`).
  The last active Administrator can't be demoted or disabled; disabling signs out open sessions.
- Migration `20261201090000_staff_accounts` adds `username`, `jobTitle`, `mustChangePassword`,
  `lastLoginAt` and makes `email` optional.
