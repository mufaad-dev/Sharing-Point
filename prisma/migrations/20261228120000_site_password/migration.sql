-- AlterTable
ALTER TABLE "Settings" ADD COLUMN "siteLocked" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Settings" ADD COLUMN "sitePasswordHash" TEXT NOT NULL DEFAULT '';
