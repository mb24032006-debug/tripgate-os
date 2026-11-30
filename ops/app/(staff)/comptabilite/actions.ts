"use server";

import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/session";
import { optStr, parseAmountToMinor, parseDate, str } from "@/lib/format";
import { ENTRY_CATEGORIES } from "./categories";

export async function addAccountingEntry(formData: FormData) {
  await requireRole("manager");
  const category = str(formData.get("category"));
  if (!(ENTRY_CATEGORIES as readonly string[]).includes(category)) throw new Error("Unknown folder.");
  const date = parseDate(formData.get("date"));
  if (!date) throw new Error("A date is required.");
  const label = str(formData.get("label"));
  if (!label) throw new Error("A label is required.");
  const amountTtcMinor = parseAmountToMinor(formData.get("amount"));
  const vatMinor = parseAmountToMinor(formData.get("vat")) || 0;
  if (!Number.isFinite(amountTtcMinor) || amountTtcMinor < 0) throw new Error("Enter a valid amount.");
  if (!Number.isFinite(vatMinor) || vatMinor < 0) throw new Error("Enter a valid VAT amount.");
  const fileUrl = optStr(formData.get("fileUrl"));
  if (fileUrl && !/^https?:\/\//i.test(fileUrl)) throw new Error("The document link must start with http:// or https://");
  await prisma.accountingEntry.create({
    data: {
      category,
      date,
      label,
      counterparty: optStr(formData.get("counterparty")),
      reference: optStr(formData.get("reference")),
      amountTtcMinor,
      vatMinor: category === "purchase" ? vatMinor : 0,
      direction: str(formData.get("direction")) === "in" ? "in" : "out",
      taxType: category === "tax" ? optStr(formData.get("taxType")) : null,
      fileUrl,
      notes: optStr(formData.get("notes")),
    },
  });
  revalidatePath("/comptabilite", "layout");
}

export async function deleteAccountingEntry(formData: FormData) {
  await requireRole("manager");
  await prisma.accountingEntry.delete({ where: { id: str(formData.get("id")) } });
  revalidatePath("/comptabilite", "layout");
}
