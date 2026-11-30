"use server";

import { prisma } from "@/lib/db";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomBytes } from "crypto";
import { hashPassword, ROLES } from "@/lib/auth";
import { requireRole } from "@/lib/session";
import { generateTempPassword, TEMP_PW_COOKIE, USERNAME_RE, usernameFromName } from "@/lib/staff";

// Team accounts — Administrator-only, like the page itself. Accounts are never deleted (a disabled
// account keeps its history: trips owned, notes left); disabling also signs out open sessions.

function readRole(formData: FormData) {
  const role = String(formData.get("role") ?? "agent");
  return (ROLES as readonly string[]).includes(role) ? role : "agent";
}

async function uniqueUsername(base: string, exceptId?: string): Promise<string> {
  let candidate = base;
  for (let i = 2; i < 100; i++) {
    const taken = await prisma.staff.findFirst({ where: { username: candidate, ...(exceptId ? { NOT: { id: exceptId } } : {}) } });
    if (!taken) return candidate;
    candidate = `${base}${i}`;
  }
  return `${base}${Date.now()}`;
}

// Keeps the agency from locking itself out: the last active Administrator can't be demoted or
// disabled.
async function wouldRemoveLastAdmin(staffId: string, nextRole: string, nextStatus: string) {
  const target = await prisma.staff.findUniqueOrThrow({ where: { id: staffId } });
  const isAdminNow = target.role === "administrator" && target.status === "active";
  const staysAdmin = nextRole === "administrator" && nextStatus === "active";
  if (!isAdminNow || staysAdmin) return false;
  const others = await prisma.staff.count({ where: { role: "administrator", status: "active", NOT: { id: staffId } } });
  return others === 0;
}

export async function createStaff(formData: FormData) {
  await requireRole("administrator");
  const name = String(formData.get("name") ?? "").trim();
  const jobTitle = String(formData.get("jobTitle") ?? "").trim() || null;
  const email = String(formData.get("email") ?? "").trim().toLowerCase() || null;
  const typed = String(formData.get("username") ?? "").trim().toLowerCase();
  if (!name) redirect("/staff?error=name_required");
  if (typed && !USERNAME_RE.test(typed)) redirect("/staff?error=username_invalid");
  if (typed && (await prisma.staff.findFirst({ where: { username: typed } }))) redirect("/staff?error=username_taken");
  if (email && (await prisma.staff.findFirst({ where: { email } }))) redirect("/staff?error=email_taken");
  const username = typed || (await uniqueUsername(usernameFromName(name) || "collaborateur"));

  // No usable password until an Administrator issues a temporary one (issueTempPassword) — the
  // random hash below matches nothing anyone knows.
  const created = await prisma.staff.create({
    data: {
      name,
      jobTitle,
      email,
      username,
      role: readRole(formData),
      passwordHash: hashPassword(randomBytes(32).toString("hex")),
      mustChangePassword: true,
    },
  });
  revalidatePath("/staff");
  redirect(`/staff/${created.id}?created=1`);
}

export async function updateStaff(formData: FormData) {
  const acting = await requireRole("administrator");
  const id = String(formData.get("staffId"));
  const self = id === acting.id;
  const current = await prisma.staff.findUniqueOrThrow({ where: { id } });
  const name = String(formData.get("name") ?? "").trim();
  const jobTitle = String(formData.get("jobTitle") ?? "").trim() || null;
  const email = String(formData.get("email") ?? "").trim().toLowerCase() || null;
  const username = String(formData.get("username") ?? "").trim().toLowerCase() || null;
  // Your own access level can't be changed from here — no accidental self-demotion.
  const role = self ? current.role : readRole(formData);
  const back = `/staff/${id}`;
  if (!name) redirect(`${back}?error=name_required`);
  if (username && !USERNAME_RE.test(username)) redirect(`${back}?error=username_invalid`);
  if (username && (await prisma.staff.findFirst({ where: { username, NOT: { id } } }))) redirect(`${back}?error=username_taken`);
  if (email && (await prisma.staff.findFirst({ where: { email, NOT: { id } } }))) redirect(`${back}?error=email_taken`);
  if (await wouldRemoveLastAdmin(id, role, current.status)) redirect(`${back}?error=last_admin`);

  await prisma.staff.update({ where: { id }, data: { name, jobTitle, email, username, role } });
  revalidatePath("/staff");
  revalidatePath("/", "layout");
  redirect(back);
}

export async function setStaffStatus(formData: FormData) {
  const acting = await requireRole("administrator");
  const id = String(formData.get("staffId"));
  const status = String(formData.get("status") ?? "active") === "disabled" ? "disabled" : "active";
  if (id === acting.id && status === "disabled") redirect(`/staff/${id}?error=last_admin`);
  const current = await prisma.staff.findUniqueOrThrow({ where: { id } });
  if (await wouldRemoveLastAdmin(id, current.role, status)) redirect(`/staff/${id}?error=last_admin`);

  await prisma.staff.update({ where: { id }, data: { status } });
  if (status === "disabled") await prisma.session.deleteMany({ where: { staffId: id } });
  revalidatePath("/staff");
  redirect(`/staff/${id}`);
}

// Issues a fresh temporary password, shown once to the Administrator through a short-lived,
// httpOnly flash cookie (never in the URL). The holder must replace it at next sign-in, and any
// open sessions on the account are signed out.
export async function issueTempPassword(formData: FormData) {
  const acting = await requireRole("administrator");
  const id = String(formData.get("staffId"));
  if (id === acting.id) redirect(`/staff/${id}`);
  const password = generateTempPassword();
  await prisma.staff.update({ where: { id }, data: { passwordHash: hashPassword(password), mustChangePassword: true } });
  await prisma.session.deleteMany({ where: { staffId: id } });
  const store = await cookies();
  store.set(TEMP_PW_COOKIE, `${id}|${password}`, {
    path: "/staff",
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge: 120,
  });
  revalidatePath("/staff");
  redirect(`/staff/${id}`);
}
