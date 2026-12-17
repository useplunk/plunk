-- Cold email gets its own disable reason, so its owner is not told the project sent phishing.
-- Adding an enum value takes no lock on the projects table.

-- AlterEnum
ALTER TYPE "ProjectDisabledReason" ADD VALUE 'COLD_OUTREACH';
