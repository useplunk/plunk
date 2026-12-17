-- Secret keys live hashed in api_keys since add_api_keys copied every project's secret there.
-- This removes the last plaintext copy. projects is small, but the drop needs a brief exclusive
-- lock on a table almost every request reads: the timeout stops it from queueing behind a long
-- query. If it times out, nothing is applied; mark it rolled back with `prisma migrate resolve`
-- and deploy again.

SET lock_timeout = '5s';

ALTER TABLE "projects" DROP COLUMN "secret";

RESET lock_timeout;
