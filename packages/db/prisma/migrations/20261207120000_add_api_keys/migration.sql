-- Multiple secret API keys per project, stored as sha256 hashes. Every existing project secret is
-- copied in as a full-access key named "Default", so integrations keep working. `api_keys` and
-- `api_key_domains` are new; `projects` and `campaigns` are small, so this runs as a normal migration.
-- The large-table columns (api_requests, emails) are in the next migration, with a lock timeout.

-- CreateEnum
CREATE TYPE "ApiKeyFormat" AS ENUM ('LEGACY', 'V1');

-- CreateTable
CREATE TABLE "api_keys" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "lastFour" TEXT NOT NULL,
    "format" "ApiKeyFormat" NOT NULL,
    "fullAccess" BOOLEAN NOT NULL DEFAULT true,
    "permissions" JSONB NOT NULL DEFAULT '{}',
    "domainRestricted" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3),
    "expiryWarnedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "createdByEmail" TEXT,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revokedById" TEXT,
    "revokedByEmail" TEXT,
    "revokeReason" TEXT,
    "replacedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_key_domains" (
    "apiKeyId" TEXT NOT NULL,
    "domainId" TEXT NOT NULL,

    CONSTRAINT "api_key_domains_pkey" PRIMARY KEY ("apiKeyId","domainId")
);

-- CreateIndex
CREATE UNIQUE INDEX "api_keys_hash_key" ON "api_keys"("hash");

-- CreateIndex
CREATE UNIQUE INDEX "api_keys_replacedById_key" ON "api_keys"("replacedById");

-- CreateIndex
CREATE INDEX "api_keys_projectId_revokedAt_idx" ON "api_keys"("projectId", "revokedAt");

-- CreateIndex
CREATE INDEX "api_keys_expiresAt_idx" ON "api_keys"("expiresAt");

-- CreateIndex
CREATE INDEX "api_key_domains_domainId_idx" ON "api_key_domains"("domainId");

-- AddForeignKey
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_revokedById_fkey" FOREIGN KEY ("revokedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_replacedById_fkey" FOREIGN KEY ("replacedById") REFERENCES "api_keys"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_key_domains" ADD CONSTRAINT "api_key_domains_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "api_keys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_key_domains" ADD CONSTRAINT "api_key_domains_domainId_fkey" FOREIGN KEY ("domainId") REFERENCES "domains"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "campaigns" ADD COLUMN "sentByApiKeyId" TEXT;

-- Copy every existing secret in as a hashed "Default" key with full access. sha256() and
-- gen_random_uuid() need PostgreSQL 13+. The hash must match hashApiKey() in @plunk/shared.
INSERT INTO "api_keys" ("id", "projectId", "name", "hash", "lastFour", "format", "createdAt", "updatedAt")
SELECT gen_random_uuid(), "id", 'Default',
       encode(sha256(convert_to("secret", 'UTF8')), 'hex'),
       right("secret", 4), 'LEGACY', "createdAt", now()
FROM "projects"
WHERE "secret" IS NOT NULL;

-- Revoking or rolling the Default key clears the plaintext secret, so it must be nullable.
ALTER TABLE "projects" ALTER COLUMN "secret" DROP NOT NULL;
