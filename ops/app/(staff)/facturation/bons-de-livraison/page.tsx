import { requireStaffPage } from "@/lib/session";
import CommercialDocList from "../CommercialDocList";

export const dynamic = "force-dynamic";

export default async function DeliveryNotesPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await requireStaffPage("manager");
  const { status = "all", q = "" } = await searchParams;
  return <CommercialDocList kind="delivery_note" status={status} q={q} />;
}
