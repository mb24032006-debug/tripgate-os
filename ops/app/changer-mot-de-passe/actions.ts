"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { getCurrentStaff } from "@/lib/session";

// The one action a holder of a temporary password can run. Deliberately not behind requireRole
// (which refuses until the password is changed) — it checks the session itself instead.
export async function setOwnPassword(formData: FormData) {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/login");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) redirect("/changer-mot-de-passe?error=pw_short");
  if (password !== confirm) redirect("/changer-mot-de-passe?error=pw_mismatch");
  const row = await prisma.staff.findUniqueOrThrow({ where: { id: staff.id } });
  if (verifyPassword(password, row.passwordHash)) redirect("/changer-mot-de-passe?error=pw_same");
  await prisma.staff.update({ where: { id: staff.id }, data: { passwordHash: hashPassword(password), mustChangePassword: false } });
  redirect("/");
}
