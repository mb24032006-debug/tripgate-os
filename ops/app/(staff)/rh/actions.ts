"use server";

import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";
import { optStr, parseAmountToMinor, parseDate, str, workingDaysBetween } from "@/lib/format";

const CONTRACTS = ["cdi", "cdd", "anapec", "internship", "freelance"];
const MARITAL = ["single", "married", "divorced", "widowed"];
const LEAVE_TYPES = ["paid", "sick", "unpaid", "exceptional", "maternity"];

function readEmployee(formData: FormData) {
  const firstName = str(formData.get("firstName"));
  const lastName = str(formData.get("lastName"));
  const hireDate = parseDate(formData.get("hireDate"));
  if (!firstName || !lastName) throw new Error("First and last name are required.");
  if (!hireDate) throw new Error("The hire date is required.");
  const salary = parseAmountToMinor(formData.get("baseSalary"));
  if (!Number.isFinite(salary) || salary < 0) throw new Error("Enter a valid salary.");
  const contractType = CONTRACTS.includes(str(formData.get("contractType"))) ? str(formData.get("contractType")) : "cdi";
  const marital = str(formData.get("maritalStatus"));
  return {
    matricule: optStr(formData.get("matricule")),
    firstName,
    lastName,
    cin: optStr(formData.get("cin")),
    cnssNumber: optStr(formData.get("cnssNumber")),
    birthDate: parseDate(formData.get("birthDate")),
    email: optStr(formData.get("email")),
    phone: optStr(formData.get("phone")),
    address: optStr(formData.get("address")),
    jobTitle: optStr(formData.get("jobTitle")),
    department: optStr(formData.get("department")),
    hireDate,
    contractType,
    contractEnd: contractType === "cdi" ? null : parseDate(formData.get("contractEnd")),
    trialEnd: parseDate(formData.get("trialEnd")),
    baseSalaryMinor: salary,
    maritalStatus: MARITAL.includes(marital) ? marital : null,
    dependants: Math.max(0, Math.min(20, Math.round(Number(formData.get("dependants")) || 0))),
    notes: optStr(formData.get("notes")),
  };
}

export async function createEmployee(formData: FormData) {
  await requireRole("manager");
  const e = await prisma.employee.create({ data: readEmployee(formData) });
  revalidatePath("/rh", "layout");
  redirect(`/rh/salaries/${e.id}`);
}

export async function updateEmployee(formData: FormData) {
  await requireRole("manager");
  const id = str(formData.get("employeeId"));
  await prisma.employee.update({ where: { id }, data: readEmployee(formData) });
  revalidatePath("/rh", "layout");
}

export async function setEmployeeStatus(formData: FormData) {
  await requireRole("manager");
  const id = str(formData.get("employeeId"));
  const left = str(formData.get("status")) === "left";
  await prisma.employee.update({
    where: { id },
    data: { status: left ? "left" : "active", leftAt: left ? parseDate(formData.get("leftAt")) ?? new Date() : null },
  });
  revalidatePath("/rh", "layout");
}

export async function createLeaveRequest(formData: FormData) {
  await requireRole("manager");
  const employeeId = str(formData.get("employeeId"));
  const startDate = parseDate(formData.get("startDate"));
  const endDate = parseDate(formData.get("endDate"));
  if (!employeeId || !startDate || !endDate) throw new Error("Employee and dates are required.");
  if (endDate < startDate) throw new Error("The end date is before the start date.");
  const type = LEAVE_TYPES.includes(str(formData.get("type"))) ? str(formData.get("type")) : "paid";
  await prisma.leaveRequest.create({
    data: { employeeId, type, startDate, endDate, days: workingDaysBetween(startDate, endDate), reason: optStr(formData.get("reason")) },
  });
  revalidatePath("/rh", "layout");
  revalidatePath("/", "layout");
}

export async function decideLeaveRequest(formData: FormData) {
  await requireRole("manager");
  const id = str(formData.get("leaveId"));
  const decision = str(formData.get("decision")) === "approved" ? "approved" : "rejected";
  await prisma.leaveRequest.update({ where: { id }, data: { status: decision, decidedAt: new Date() } });
  revalidatePath("/rh", "layout");
  revalidatePath("/", "layout");
}

export async function deleteLeaveRequest(formData: FormData) {
  await requireRole("manager");
  await prisma.leaveRequest.delete({ where: { id: str(formData.get("leaveId")) } });
  revalidatePath("/rh", "layout");
}
