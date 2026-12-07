-- Per-project IP allowlist for secret API keys and SMTP credentials.
-- Disabled by default, so existing projects keep accepting requests from any IP.

-- AlterTable
ALTER TABLE "projects" ADD COLUMN "ipWhitelistingEnabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ip_allowlist_entries" (
    "id" TEXT NOT NULL,
    "cidr" TEXT NOT NULL,
    "description" TEXT,
    "projectId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ip_allowlist_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ip_allowlist_entries_projectId_idx" ON "ip_allowlist_entries"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "ip_allowlist_entries_projectId_cidr_key" ON "ip_allowlist_entries"("projectId", "cidr");

-- AddForeignKey
ALTER TABLE "ip_allowlist_entries" ADD CONSTRAINT "ip_allowlist_entries_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
