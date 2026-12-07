-- Which API key made a request or sent an email. Both tables are large. Adding a nullable column
-- without a default is a catalog-only change, but it still needs a brief ACCESS EXCLUSIVE lock; the
-- timeout stops it from queueing behind a long query or a pg_dump and blocking every write to
-- `emails` meanwhile. If it times out the deploy fails cleanly: retry it.
-- No foreign keys: key rows are never deleted. The api_requests index is built in the background
-- (see background-index-builder.ts).

SET lock_timeout = '5s';

-- AlterTable
ALTER TABLE "api_requests" ADD COLUMN "apiKeyId" TEXT;

-- AlterTable
ALTER TABLE "emails" ADD COLUMN "apiKeyId" TEXT;

RESET lock_timeout;
