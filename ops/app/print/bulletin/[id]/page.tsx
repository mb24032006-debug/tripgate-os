import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import PayslipDocument from "@/app/(staff)/paie/PayslipDocument";
import PrintButton from "../../PrintButton";

export const dynamic = "force-dynamic";

export default async function PrintPayslip({ params }: { params: Promise<{ id: string }> }) {
  await requireStaffPage("administrator");
  const locale = await getLocale();
  const { id } = await params;
  const [slip, company] = await Promise.all([prisma.payslip.findUnique({ where: { id }, include: { employee: true } }), prisma.companyProfile.findFirst()]);
  if (!slip) notFound();
  return (
    <div style={{ padding: "24px 16px", background: "#e9e5dc", minHeight: "100vh" }}>
      <div className="no-print" style={{ maxWidth: 860, margin: "0 auto 14px", display: "flex", justifyContent: "flex-end" }}>
        <PrintButton label={tx(locale, "print")} />
      </div>
      <PayslipDocument slip={slip} company={company} locale={locale} />
    </div>
  );
}
