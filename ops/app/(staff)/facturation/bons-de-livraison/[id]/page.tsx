import DocumentPage from "../../DocumentPage";

export const dynamic = "force-dynamic";

export default async function DeliveryNotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DocumentPage id={id} />;
}
