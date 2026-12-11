-- Domains are case-insensitive in DNS and AWS SES, but domains.domain was compared case-sensitively,
-- so a mixed-case variant of another project's domain slipped past the ownership checks while acting
-- on that project's SES identity (GHSA-5572-jgph-jm78). The app now lowercases every domain; this
-- lowercases the rows already stored and makes Postgres refuse any mixed-case value from now on.
--
-- Two rows of one project that differ only in case would collide on ("projectId", domain). Rather
-- than pick one and delete the other here, the migration stops and names them: merge them by hand
-- (move any API key domain limits to the row you keep), then deploy again. domains is small, so
-- the update and the constraint check are quick; lock_timeout keeps them from queueing behind a
-- long query. If either times out, nothing is applied: mark it rolled back with
-- `prisma migrate resolve` and deploy again.

SET lock_timeout = '5s';

DO $$
DECLARE
  collisions text;
BEGIN
  SELECT string_agg("projectId" || ': ' || "domain", ', ')
    INTO collisions
    FROM (
      SELECT "projectId", lower(btrim("domain")) AS domain
        FROM "domains"
       GROUP BY "projectId", lower(btrim("domain"))
      HAVING count(*) > 1
    ) duplicates;

  IF collisions IS NOT NULL THEN
    RAISE EXCEPTION 'domains differing only in case within one project, merge them first: %', collisions;
  END IF;
END $$;

UPDATE "domains" SET "domain" = lower(btrim("domain")) WHERE "domain" <> lower(btrim("domain"));

ALTER TABLE "domains" ADD CONSTRAINT "domains_domain_lowercase" CHECK ("domain" = lower(btrim("domain")));

RESET lock_timeout;
