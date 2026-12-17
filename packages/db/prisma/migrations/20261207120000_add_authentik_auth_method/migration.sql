-- Sign-in through Authentik. Adding an enum value takes no lock on the users table.

-- AlterEnum
ALTER TYPE "AuthMethod" ADD VALUE 'AUTHENTIK_OAUTH';
