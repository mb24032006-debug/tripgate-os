"use server";

import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";
import { CLIENT_TYPES, CURRENCIES, isPaymentTerm } from "@/lib/invoicing";
import { optStr, str } from "@/lib/format";

// Billing profiles live on the CRM's Customer row (one customer, one record), so a client created
// here is the same person or company the travel side sees, and vice versa.

function readProfile(formData: FormData) {
  const clientType = str(formData.get("clientType"));
  const currency = str(formData.get("currency")).toUpperCase();
  const terms = str(formData.get("paymentTerms"));
  // ICE: keep the digits only, so "001 234 567 000 089" pastes fine.
  const iceRaw = str(formData.get("ice")).replace(/\D/g, "");
  return {
    name: str(formData.get("name")),
    clientType: (CLIENT_TYPES as readonly string[]).includes(clientType) ? clientType : "company",
    ice: iceRaw || null,
    address: optStr(formData.get("address")),
    vatApplicable: str(formData.get("vatApplicable")) !== "no",
    paymentTerms: isPaymentTerm(terms) ? terms : null,
    currency: (CURRENCIES as readonly string[]).includes(currency) ? currency : "MAD",
    notes: optStr(formData.get("notes")),
  };
}

function refresh(id?: string) {
  revalidatePath("/facturation", "layout");
  revalidatePath("/customers");
  if (id) revalidatePath(`/customers/${id}`);
}

export async function createBillingClient(formData: FormData) {
  await requireRole("manager");
  const data = readProfile(formData);
  if (!data.name) redirect("/facturation/clients/nouveau?error=name_required");
  if (data.ice && data.ice.length !== 15) redirect("/facturation/clients/nouveau?error=ice_invalid");
  // Same name already in the CRM → complete that record rather than create a twin.
  const existing = await prisma.customer.findFirst({
    where: { name: { equals: data.name, mode: "insensitive" }, archivedAt: null },
    select: { id: true },
  });
  if (existing) redirect(`/facturation/clients/nouveau?error=client_exists&existing=${existing.id}`);
  const c = await prisma.customer.create({ data });
  refresh(c.id);
  redirect(`/facturation/clients/${c.id}?saved=1`);
}

export async function updateBillingClient(formData: FormData) {
  await requireRole("manager");
  const id = str(formData.get("customerId"));
  const data = readProfile(formData);
  if (!data.name) redirect(`/facturation/clients/${id}?error=name_required`);
  if (data.ice && data.ice.length !== 15) redirect(`/facturation/clients/${id}?error=ice_invalid`);
  await prisma.customer.update({ where: { id }, data });
  refresh(id);
  redirect(`/facturation/clients/${id}?saved=1`);
}
