-- AlterTable
ALTER TABLE "Reservation" ADD COLUMN "city" TEXT;
ALTER TABLE "Reservation" ADD COLUMN "houseNumber" TEXT;
ALTER TABLE "Reservation" ADD COLUMN "postalCode" TEXT;
ALTER TABLE "Reservation" ADD COLUMN "street" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "city" TEXT;
ALTER TABLE "User" ADD COLUMN "houseNumber" TEXT;
ALTER TABLE "User" ADD COLUMN "postalCode" TEXT;
ALTER TABLE "User" ADD COLUMN "street" TEXT;
