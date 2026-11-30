"use server";

import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/session";
import { optStr, parseDate, str } from "@/lib/format";
import { DOC_FOLDERS } from "@/lib/modules";

// Reference prefixes per folder — DA-2026-008 style, the way the register is read aloud.
const PREFIX: Record<string, string> = { notes: "NS", admin: "DA", contracts: "CT", hr: "RH", tax: "FS", quality: "QP", mail: "CR", minutes: "PV" };

export async function addCompanyDocument(formData: FormData) {
  await requireRole("manager");
  const folder = str(formData.get("folder"));
  if (!(DOC_FOLDERS as readonly string[]).includes(folder)) throw new Error("Unknown folder.");
  const title = str(formData.get("title"));
  if (!title) throw new Error("A title is required.");
  const fileUrl = optStr(formData.get("fileUrl"));
  if (fileUrl && !/^https?:\/\//i.test(fileUrl)) throw new Error("The document link must start with http:// or https://");
  let reference = optStr(formData.get("reference"));
  if (!reference) {
    const year = new Date().getFullYear();
    const prefix = `${PREFIX[folder]}-${year}-`;
    const n = await prisma.companyDocument.count({ where: { reference: { startsWith: prefix } } });
    reference = `${prefix}${String(n + 1).padStart(3, "0")}`;
  }
  await prisma.companyDocument.create({
    data: {
      folder,
      title,
      reference,
      description: optStr(formData.get("description")),
      issuedAt: parseDate(formData.get("issuedAt")),
      expiresAt: parseDate(formData.get("expiresAt")),
      fileUrl,
    },
  });
  revalidatePath("/documents", "layout");
  revalidatePath("/", "layout");
}

export async function deleteCompanyDocument(formData: FormData) {
  await requireRole("manager");
  await prisma.companyDocument.delete({ where: { id: str(formData.get("id")) } });
  revalidatePath("/documents", "layout");
  revalidatePath("/", "layout");
}
