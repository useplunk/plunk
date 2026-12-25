-- Passkeys and security keys as a second factor, stored next to authenticator apps.
-- mfa_factors holds a row per user with two-factor authentication, so the index builds instantly.

-- AlterEnum
ALTER TYPE "MfaFactorType" ADD VALUE 'PASSKEY';

-- AlterTable
ALTER TABLE "mfa_factors" ADD COLUMN     "counter" BIGINT,
ADD COLUMN     "credentialId" TEXT,
ADD COLUMN     "name" TEXT,
ADD COLUMN     "publicKey" BYTEA,
ADD COLUMN     "transports" TEXT[];

-- CreateIndex
CREATE UNIQUE INDEX "mfa_factors_credentialId_key" ON "mfa_factors"("credentialId");
