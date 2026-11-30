-- Team accounts: sign-in by identifiant, job title, temporary passwords, last sign-in.
-- Additive except one relaxation: Staff.email becomes optional (existing values untouched).

-- AlterTable
ALTER TABLE "Staff" ADD COLUMN     "jobTitle" TEXT,
ADD COLUMN     "lastLoginAt" TIMESTAMP(3),
ADD COLUMN     "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "username" TEXT,
ALTER COLUMN "email" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Staff_username_key" ON "Staff"("username");
