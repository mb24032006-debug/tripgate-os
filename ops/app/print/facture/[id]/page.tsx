import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import InvoiceDocument from "@/app/(staff)/facturation/InvoiceDocument";
import PrintButton from "../../PrintButton";

export const dynamic = "force-dynamic";

// Outside the staff shell on purpose (no sidebar or topbar on paper) — but still staff-only.
// "Imprimer / PDF" uses the browser's own print dialog, which also saves to PDF.
export default async function PrintInvoice({ params }: { params: Promise<{ id: string }> }) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const { id } = await params;
  const [invoice, company] = await Promise.all([
    prisma.invoice.findUnique({ where: { id }, include: { lines: { orderBy: { sortOrder: "asc" } }, creditedInvoice: { select: { number: true } }, source: { select: { kind: true, number: true } } } }),
    prisma.companyProfile.findFirst(),
  ]);
  if (!invoice) notFound();
  return (
    <div style={{ padding: "24px 16px", background: "#e9e5dc", minHeight: "100vh" }}>
      <div className="no-print" style={{ maxWidth: 860, margin: "0 auto 14px", display: "flex", justifyContent: "flex-end" }}>
        <PrintButton label={tx(locale, "print")} />
      </div>
      <InvoiceDocument doc={invoice} company={company} locale={locale} />
    </div>
  );
}
