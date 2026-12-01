import { requireStaffPage } from "@/lib/session";
import NewDocument from "../../NewDocument";

export const dynamic = "force-dynamic";

export default async function NewDeliveryNotePage({ searchParams }: { searchParams: Promise<{ booking?: string; customer?: string }> }) {
  await requireStaffPage("manager");
  const { booking, customer } = await searchParams;
  return <NewDocument kind="delivery_note" preBooking={booking} preCustomer={customer} />;
}
