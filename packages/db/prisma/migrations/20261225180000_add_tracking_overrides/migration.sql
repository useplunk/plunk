-- Per-template, per-campaign and per-email overrides of the project's TrackingMode, and a record
-- of whether each email was tracked.
--
-- Every column is either nullable without a default or has a constant default, so each ALTER is
-- catalog-only regardless of table size. Nothing is backfilled: "tracked" stays null for emails
-- sent before this, and reports count those as tracked, as they did until now.

-- AlterTable
ALTER TABLE "templates" ADD COLUMN "tracking" BOOLEAN;

-- AlterTable
ALTER TABLE "campaigns" ADD COLUMN "tracking" BOOLEAN,
ADD COLUMN "untrackedCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "emails" ADD COLUMN "trackingOverride" BOOLEAN,
ADD COLUMN "tracked" BOOLEAN;
