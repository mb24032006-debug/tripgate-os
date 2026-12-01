import Link from "next/link";
import { prisma } from "@/lib/db";
import { BILLING_KINDS } from "@/lib/invoicing";
import { getLocale } from "@/lib/i18n";
import { tx, MONTHS } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { MONTH_ACCENTS } from "./categories";
import { Icon } from "../ModuleIcons";

export const dynamic = "force-dynamic";

// The year's accounting file: twelve month folders, each showing how many sales and documents it
// holds — what the accountant collects at month end.
export default async function AccountingYear({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1], v?: Record<string, string | number>) => tx(locale, k, v);
  const { year: yRaw } = await searchParams;
  const year = Number(yRaw) || new Date().getFullYear();
  const from = new Date(year, 0, 1);
  const to = new Date(year + 1, 0, 1);
  const [entries, invoices] = await Promise.all([
    prisma.accountingEntry.findMany({ where: { date: { gte: from, lt: to } }, select: { date: true } }),
    prisma.invoice.findMany({ where: { kind: { in: [...BILLING_KINDS] }, issueDate: { gte: from, lt: to }, status: { notIn: ["draft", "cancelled"] } }, select: { issueDate: true } }),
  ]);
  const sales = Array(12).fill(0);
  const docs = Array(12).fill(0);
  invoices.forEach((i) => sales[i.issueDate.getMonth()]++);
  entries.forEach((e) => docs[e.date.getMonth()]++);
  const thisYear = new Date().getFullYear();

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modCompta")}</div>
          <h1>{L("accountingTitle", { year })}</h1>
          <p className="muted">{L("accountingSubtitle")}</p>
        </div>
        <form className="actions inline-form">
          <label className="muted" style={{ fontSize: "0.8rem" }}>{L("year")}</label>
          <select name="year" defaultValue={year}>
            {[thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <button className="btn btn-sm" type="submit">OK</button>
        </form>
      </div>
      <div className="folder-grid">
        {MONTHS[locale].map((m, i) => (
          <Link key={m} href={`/comptabilite/${year}/${i + 1}`} className="folder-card" style={{ ["--accent" as string]: MONTH_ACCENTS[i] }}>
            <div className="fc-title"><Icon name="folder" size={18} />{m} {year}</div>
            <div className="fc-desc">{L("monthFolderDesc")}</div>
            <div className="fc-chips">
              <span className="chip">{L("chipSales", { n: sales[i] })}</span>
              <span className="chip">{L("chipFiles", { n: docs[i] })}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
