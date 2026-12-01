import { requireStaffPage } from "@/lib/session";
import CommercialDocList from "../CommercialDocList";

export const dynamic = "force-dynamic";

export default async function PurchaseOrdersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await requireStaffPage("manager");
  const { status = "all", q = "" } = await searchParams;
  return <CommercialDocList kind="purchase_order" status={status} q={q} />;
}
