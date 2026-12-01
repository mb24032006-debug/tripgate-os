import DocumentPage from "../../DocumentPage";

export const dynamic = "force-dynamic";

// Invoices and credit notes; purchase orders and delivery notes render the same screen under
// their own lists (bons-de-commande/[id], bons-de-livraison/[id]).
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DocumentPage id={id} />;
}
