import {Prisma} from '@plunk/db';
import type {ApiKeyPermissions} from '@plunk/shared';
import {hashApiKey, lastFour, parseApiKey} from '@plunk/shared/api-keys';
import signale from 'signale';

import {prisma} from '../database/prisma.js';
import {redis, REDIS_ONE_MINUTE} from '../database/redis.js';
import {ErrorCode, HttpException} from '../exceptions/index.js';
import {Keys} from './keys.js';

/** What authentication needs about a key, cached by hash. Dates are ISO strings once cached. */
export interface CachedApiKey {
  id: string;
  projectId: string;
  projectDisabled: boolean;
  fullAccess: boolean;
  permissions: ApiKeyPermissions;
  domainRestricted: boolean;
  domainIds: string[];
  expiresAt: string | null;
  revokedAt: string | null;
  /** When the key was rolled, if it was. Expiry after a roll gets its own wording. */
  replacedAt: string | null;
}

export interface AuthenticatedApiKey {
  apiKeyId: string;
  projectId: string;
  projectDisabled: boolean;
  fullAccess: boolean;
  permissions: ApiKeyPermissions;
  /** null when the key may send from any of the project's domains */
  domainIds: string[] | null;
}

const LAST_USED_THROTTLE_SECONDS = 5 * 60;

export const NOT_A_SECRET_KEY_MESSAGE =
  'Invalid secret API key. This endpoint requires a secret key (sk_*), not a public key.';

function formatDate(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

export class ApiKeyService {
  /**
   * Checks a bearer token and returns what the key may do, or throws a 401. Used by requireAuth,
   * requireSecretKey and (through the API) SMTP. The cache is keyed by the key's hash, so plaintext
   * keys never appear in Redis key names.
   */
  public static async authenticate(key: string): Promise<AuthenticatedApiKey> {
    const parsed = parseApiKey(key);

    if (parsed.format === 'INVALID') {
      throw new HttpException(401, NOT_A_SECRET_KEY_MESSAGE, ErrorCode.INVALID_API_KEY);
    }

    const hash = hashApiKey(key);
    let found = await this.lookup(hash);

    if (!found && parsed.format === 'LEGACY') {
      found = await this.adoptLegacySecret(key, hash);
    }

    if (!found) {
      throw new HttpException(401, NOT_A_SECRET_KEY_MESSAGE, ErrorCode.INVALID_API_KEY);
    }

    if (found.revokedAt) {
      throw new HttpException(401, 'This API key has been revoked.', ErrorCode.API_KEY_REVOKED);
    }

    if (found.expiresAt && new Date(found.expiresAt).getTime() <= Date.now()) {
      const message = found.replacedAt
        ? `This key was replaced on ${formatDate(found.replacedAt)} and stopped working on ${formatDate(found.expiresAt)}. Use the new key.`
        : `This API key expired on ${formatDate(found.expiresAt)}.`;
      throw new HttpException(401, message, ErrorCode.API_KEY_EXPIRED);
    }

    this.markUsed(found.id);

    return {
      apiKeyId: found.id,
      projectId: found.projectId,
      projectDisabled: found.projectDisabled,
      fullAccess: found.fullAccess,
      permissions: found.permissions,
      domainIds: found.domainRestricted ? found.domainIds : null,
    };
  }

  /** Cached for a minute. A miss is not cached: unknown keys fall through to the database each time. */
  private static async lookup(hash: string): Promise<CachedApiKey | null> {
    const cacheKey = Keys.ApiKey.hash(hash);
    const cached = await redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as CachedApiKey;
    }

    const row = await prisma.apiKey.findUnique({
      where: {hash},
      select: {
        id: true,
        projectId: true,
        fullAccess: true,
        permissions: true,
        domainRestricted: true,
        expiresAt: true,
        revokedAt: true,
        project: {select: {disabled: true}},
        domains: {select: {domainId: true}},
        replacedBy: {select: {createdAt: true}},
      },
    });

    if (!row) {
      return null;
    }

    const value: CachedApiKey = {
      id: row.id,
      projectId: row.projectId,
      projectDisabled: row.project.disabled,
      fullAccess: row.fullAccess,
      permissions: (row.permissions ?? {}) as ApiKeyPermissions,
      domainRestricted: row.domainRestricted,
      domainIds: row.domains.map(d => d.domainId),
      expiresAt: row.expiresAt?.toISOString() ?? null,
      revokedAt: row.revokedAt?.toISOString() ?? null,
      replacedAt: row.replacedBy?.createdAt.toISOString() ?? null,
    };

    await redis.set(cacheKey, JSON.stringify(value), 'EX', REDIS_ONE_MINUTE);
    return value;
  }

  /**
   * Release A only: a legacy key with no row is looked up once in projects.secret, where an old
   * container may have written it (a project created or regenerated during the rollout). If it is
   * there, its row is created and used. Removed with projects.secret in Release B.
   */
  private static async adoptLegacySecret(key: string, hash: string): Promise<CachedApiKey | null> {
    const project = await prisma.project.findUnique({where: {secret: key}, select: {id: true}});
    if (!project) {
      return null;
    }

    try {
      await prisma.apiKey.upsert({
        where: {hash},
        create: {projectId: project.id, name: 'Default', hash, lastFour: lastFour(key), format: 'LEGACY'},
        update: {},
      });
    } catch (error) {
      // Two requests racing on the same new key: the other one created the row.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
        throw error;
      }
    }

    return this.lookup(hash);
  }

  /** Writes lastUsedAt at most every 5 minutes per key, without holding up the request. */
  private static markUsed(id: string): void {
    void redis
      .set(Keys.ApiKey.used(id), '1', 'EX', LAST_USED_THROTTLE_SECONDS, 'NX')
      .then(set => {
        if (set === 'OK') {
          return prisma.apiKey.update({where: {id}, data: {lastUsedAt: new Date()}});
        }
      })
      .catch(error => signale.warn('[API-KEYS] Failed to record lastUsedAt:', error));
  }

  /** Drops cached auth data so a revoke, roll or edit applies to the next request. */
  public static async invalidate(hashes: string[]): Promise<void> {
    if (hashes.length) {
      await redis.del(...hashes.map(hash => Keys.ApiKey.hash(hash)));
    }
  }

  /**
   * Post-deploy check for Release A, run at worker boot; safe to run any number of times.
   *
   * A project whose legacy secret no longer matches its migrated Default key had "Regenerate"
   * clicked on an old container during the rollout. Its stale legacy row is revoked (as Regenerate
   * would have done) and the current secret gets a row. Rolled legacy keys are left alone: rolling
   * clears projects.secret, so those projects are not considered at all.
   */
  public static async reconcileLegacySecrets(): Promise<{revoked: number; inserted: number}> {
    const revoked = await prisma.$queryRaw<{hash: string}[]>`
      UPDATE "api_keys" AS k
      SET "revokedAt" = now(), "revokeReason" = 'regenerated during migration', "updatedAt" = now()
      FROM "projects" AS p
      WHERE k."projectId" = p."id"
        AND p."secret" IS NOT NULL
        AND k."format" = 'LEGACY'
        AND k."revokedAt" IS NULL
        AND k."replacedById" IS NULL
        AND k."hash" <> encode(sha256(convert_to(p."secret", 'UTF8')), 'hex')
      RETURNING k."hash"
    `;

    const inserted = await prisma.$executeRaw`
      INSERT INTO "api_keys" ("id", "projectId", "name", "hash", "lastFour", "format", "createdAt", "updatedAt")
      SELECT gen_random_uuid(), p."id", 'Default',
             encode(sha256(convert_to(p."secret", 'UTF8')), 'hex'),
             right(p."secret", 4), 'LEGACY', now(), now()
      FROM "projects" AS p
      WHERE p."secret" IS NOT NULL
      ON CONFLICT ("hash") DO NOTHING
    `;

    await this.invalidate(revoked.map(r => r.hash));

    return {revoked: revoked.length, inserted};
  }
}
