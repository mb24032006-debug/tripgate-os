import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { createEmployee } from "../../actions";
import EmployeeForm from "../../EmployeeForm";

export const dynamic = "force-dynamic";

export default async function NewEmployeePage() {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const depts = await prisma.employee.findMany({ where: { department: { not: null } }, distinct: ["department"], select: { department: true } });
  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{tx(locale, "modRh")}</div>
          <h1>{tx(locale, "newEmployeeTitle")}</h1>
        </div>
      </div>
      <div className="panel">
        <div className="panel-body">
          <EmployeeForm action={createEmployee} locale={locale} departments={depts.map((d) => d.department!).filter(Boolean)} />
        </div>
      </div>
    </div>
  );
}
