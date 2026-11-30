"use server";

import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/session";
import { computePayslip, getPayrollRates, seniorityRate, type PayrollRates } from "@/lib/payroll";
import { parseAmountToMinor, str } from "@/lib/format";

// Payroll is Administrator-only — salaries are the most sensitive figures in the app.

function periodEnd(period: string): Date {
  const [y, m] = period.split("-").map(Number);
  return new Date(y, m, 0);
}

function validPeriod(raw: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) throw new Error("Invalid period.");
  return raw;
}

async function computeFor(employee: { hireDate: Date; dependants: number }, base: number, variables: { bonusesMinor: number; overtimeMinor: number; allowancesMinor: number; advanceMinor: number }, period: string, rates: PayrollRates) {
  const r = computePayslip(
    { baseSalaryMinor: base, seniorityRatePct: seniorityRate(employee.hireDate, periodEnd(period)), dependants: employee.dependants, ...variables },
    rates,
  );
  return {
    baseSalaryMinor: base,
    ...variables,
    seniorityBonusMinor: r.seniorityBonusMinor,
    grossMinor: r.grossMinor,
    cnssEmployeeMinor: r.cnssEmployeeMinor,
    amoEmployeeMinor: r.amoEmployeeMinor,
    irMinor: r.irMinor,
    netPayMinor: r.netPayMinor,
    employerChargesMinor: r.employerChargesMinor,
    employerCostMinor: r.employerCostMinor,
    details: JSON.stringify(r.details),
  };
}

// Creates a draft for every active employee (hired by the end of the period) who doesn't have one
// yet. Existing payslips — drafts included — are left untouched.
export async function generatePayslips(formData: FormData) {
  await requireRole("administrator");
  const period = validPeriod(str(formData.get("period")));
  const end = periodEnd(period);
  const rates = await getPayrollRates();
  const [employees, existing] = await Promise.all([
    prisma.employee.findMany({ where: { status: "active", hireDate: { lte: end } } }),
    prisma.payslip.findMany({ where: { period }, select: { employeeId: true } }),
  ]);
  const has = new Set(existing.map((p) => p.employeeId));
  for (const e of employees) {
    if (has.has(e.id)) continue;
    const data = await computeFor(e, e.baseSalaryMinor, { bonusesMinor: 0, overtimeMinor: 0, allowancesMinor: 0, advanceMinor: 0 }, period, rates);
    await prisma.payslip.create({ data: { employeeId: e.id, period, ...data } });
  }
  revalidatePath("/paie", "layout");
}

export async function updatePayslip(formData: FormData) {
  await requireRole("administrator");
  const id = str(formData.get("payslipId"));
  const p = await prisma.payslip.findUniqueOrThrow({ where: { id }, include: { employee: true } });
  if (p.status !== "draft") throw new Error("Only a draft payslip can be changed.");
  const read = (k: string) => {
    const v = parseAmountToMinor(formData.get(k));
    if (!Number.isFinite(v) || v < 0) throw new Error("Enter valid amounts.");
    return v;
  };
  const base = formData.get("baseSalary") != null ? read("baseSalary") : p.baseSalaryMinor;
  const data = await computeFor(
    p.employee,
    base,
    { bonusesMinor: read("bonuses"), overtimeMinor: read("overtime"), allowancesMinor: read("allowances"), advanceMinor: read("advance") },
    p.period,
    await getPayrollRates(),
  );
  await prisma.payslip.update({ where: { id }, data });
  revalidatePath("/paie", "layout");
}

export async function setPayslipStatus(formData: FormData) {
  await requireRole("administrator");
  const id = str(formData.get("payslipId"));
  const status = str(formData.get("status"));
  if (!["draft", "validated", "paid"].includes(status)) throw new Error("Invalid status.");
  await prisma.payslip.update({ where: { id }, data: { status } });
  revalidatePath("/paie", "layout");
}

export async function deletePayslip(formData: FormData) {
  await requireRole("administrator");
  const id = str(formData.get("payslipId"));
  const p = await prisma.payslip.findUniqueOrThrow({ where: { id } });
  if (p.status !== "draft") throw new Error("Only a draft payslip can be deleted.");
  await prisma.payslip.delete({ where: { id } });
  revalidatePath("/paie", "layout");
}

export async function savePayrollRates(formData: FormData) {
  await requireRole("administrator");
  const num = (k: string) => {
    const v = Number(String(formData.get(k) ?? "").replace(",", "."));
    if (!Number.isFinite(v) || v < 0) throw new Error(`Invalid value for ${k}.`);
    return v;
  };
  const brackets: PayrollRates["irBrackets"] = [];
  for (let i = 0; i < 8; i++) {
    const rateRaw = String(formData.get(`b${i}_rate`) ?? "").trim();
    if (!rateRaw) continue;
    const upToRaw = String(formData.get(`b${i}_upTo`) ?? "").trim();
    brackets.push({ upTo: upToRaw ? num(`b${i}_upTo`) : null, rate: num(`b${i}_rate`), deduction: num(`b${i}_deduction`) });
  }
  brackets.sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity));
  if (!brackets.length || brackets[brackets.length - 1].upTo != null) throw new Error("The last bracket must have no upper limit.");
  const rates: PayrollRates = {
    irBrackets: brackets,
    cnssEmployee: num("cnssEmployee"),
    cnssEmployer: num("cnssEmployer"),
    cnssCeiling: num("cnssCeiling"),
    amoEmployee: num("amoEmployee"),
    amoEmployer: num("amoEmployer"),
    familyAllowance: num("familyAllowance"),
    tfp: num("tfp"),
    profLowRate: num("profLowRate"),
    profHighRate: num("profHighRate"),
    profThreshold: num("profThreshold"),
    profCap: num("profCap"),
    familyPerPerson: num("familyPerPerson"),
    familyMaxPersons: num("familyMaxPersons"),
  };
  const existing = await prisma.payrollSettings.findFirst();
  if (existing) await prisma.payrollSettings.update({ where: { id: existing.id }, data: { data: JSON.stringify(rates) } });
  else await prisma.payrollSettings.create({ data: { data: JSON.stringify(rates) } });
  revalidatePath("/paie", "layout");
}

export async function resetPayrollRates() {
  await requireRole("administrator");
  // No row = lib/payroll.ts's DEFAULT_RATES apply again.
  await prisma.payrollSettings.deleteMany();
  revalidatePath("/paie", "layout");
}
