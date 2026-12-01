-- Facturation: billing profile on customers, purchase orders / delivery notes linked to the
-- document they come from, payment terms snapshot. Additive only.

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "address" TEXT,
ADD COLUMN     "clientType" TEXT,
ADD COLUMN     "currency" TEXT,
ADD COLUMN     "ice" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "paymentTerms" TEXT,
ADD COLUMN     "vatApplicable" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "paymentTerms" TEXT,
ADD COLUMN     "sourceId" TEXT;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
