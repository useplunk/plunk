import {Prisma} from '@plunk/db';
import type {ApiKeyPermissions, ApiKeyRollWindow} from '@plunk/shared';
import {API_KEY_ROLL_WINDOW_MS, MAX_ACTIVE_API_KEYS} from '@plunk/shared';
import {generateApiKey, hashApiKey, lastFour, parseApiKey} from '@plunk/shared/api-keys';
import type {ApiKeyList, ApiKeyMetadata, ApiKeyWithSecret} from '@plunk/types';
import signale from 'signale';

import {prisma} from '../database/prisma.js';
import {redis, REDIS_ONE_MINUTE} from '../database/redis.js';
import {BadRequest, ConflictError, ErrorCode, HttpException, NotFound} from '../exceptions/index.js';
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

const METADATA_SELECT = {
  id: true,
  name: true,
  lastFour: true,
  format: true,
  fullAccess: true,
  permissions: true,
  domainRestricted: true,
  domains: {select: {domain: {select: {id: true, domain: true}}}},
  expiresAt: true,
  createdAt: true,
  createdByEmail: true,
  lastUsedAt: true,
  revokedAt: true,
  revokedByEmail: true,
  revokeReason: true,
  replacedById: true,
} satisfies Prisma.ApiKeySelect;

type MetadataRow = Prisma.ApiKeyGetPayload<{select: typeof METADATA_SELECT}>;

function present(row: MetadataRow): ApiKeyMetadata {
  return {
    ...row,
    permissions: (row.permissions ?? {}) as ApiKeyMetadata['permissions'],
    domains: row.domains.map(d => d.domain).sort((a, b) => a.domain.localeCompare(b.domain)),
    expiresAt: row.expiresAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
  };
}

/** Usable keys: not revoked and not past their expiry. */
function activeWhere(projectId: string, now = new Date()): Prisma.ApiKeyWhereInput {
  return {projectId, revokedAt: null, OR: [{expiresAt: null}, {expiresAt: {gt: now}}]};
}

export interface Actor {
  id: string;
  email: string;
}

export interface ApiKeyScopeInput {
  fullAccess: boolean;
  permissions?: ApiKeyPermissions;
  /** null: any domain of the project */
  domainIds?: string[] | null;
}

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

  public static async list(projectId: string, status: 'active' | 'revoked'): Promise<ApiKeyList> {
    const now = new Date();
    const active = activeWhere(projectId, now);
    const inactive: Prisma.ApiKeyWhereInput = {projectId, NOT: active};

    const [rows, activeCount, inactiveCount] = await Promise.all([
      prisma.apiKey.findMany({
        where: status === 'active' ? active : inactive,
        select: METADATA_SELECT,
        orderBy: status === 'active' ? {createdAt: 'desc'} : [{revokedAt: {sort: 'desc', nulls: 'last'}}, {expiresAt: 'desc'}],
        take: status === 'active' ? MAX_ACTIVE_API_KEYS * 2 : 200,
      }),
      prisma.apiKey.count({where: active}),
      prisma.apiKey.count({where: inactive}),
    ]);

    return {keys: rows.map(present), counts: {active: activeCount, inactive: inactiveCount}};
  }

  public static async get(projectId: string, keyId: string): Promise<ApiKeyMetadata & {hash: string}> {
    const row = await prisma.apiKey.findFirst({
      where: {id: keyId, projectId},
      select: {...METADATA_SELECT, hash: true},
    });
    if (!row) {
      throw new NotFound('API key');
    }
    return {...present(row), hash: row.hash};
  }

  /** Domains a key may be limited to: verified domains of this project only. */
  private static async assertDomains(projectId: string, domainIds: string[]): Promise<void> {
    const unique = [...new Set(domainIds)];
    const found = await prisma.domain.count({where: {id: {in: unique}, projectId, verified: true}});
    if (found !== unique.length) {
      throw new BadRequest('A key can only be limited to verified domains of this project.');
    }
  }

  private static scopeData(scope: ApiKeyScopeInput) {
    return {
      fullAccess: scope.fullAccess,
      permissions: (scope.fullAccess ? {} : (scope.permissions ?? {})) as Prisma.InputJsonValue,
      domainRestricted: Array.isArray(scope.domainIds),
    };
  }

  public static async create(
    projectId: string,
    actor: Actor,
    input: ApiKeyScopeInput & {name: string; expiresAt?: Date | null},
  ): Promise<ApiKeyWithSecret> {
    if (input.domainIds) {
      await this.assertDomains(projectId, input.domainIds);
    }

    const activeCount = await prisma.apiKey.count({where: activeWhere(projectId)});
    if (activeCount >= MAX_ACTIVE_API_KEYS) {
      throw new ConflictError(
        `A project can have at most ${MAX_ACTIVE_API_KEYS} active API keys. Revoke one you no longer use first.`,
      );
    }

    const key = generateApiKey();
    const row = await prisma.apiKey.create({
      data: {
        projectId,
        name: input.name,
        hash: hashApiKey(key),
        lastFour: lastFour(key),
        format: 'V1',
        ...this.scopeData(input),
        expiresAt: input.expiresAt ?? null,
        createdById: actor.id,
        createdByEmail: actor.email,
        domains: input.domainIds?.length ? {create: [...new Set(input.domainIds)].map(domainId => ({domainId}))} : undefined,
      },
      select: METADATA_SELECT,
    });

    return {...present(row), key};
  }

  /** The key as an edit would leave it, for deciding whether the edit widens it. */
  public static nextScope(
    current: ApiKeyMetadata,
    input: {fullAccess?: boolean; permissions?: ApiKeyPermissions; domainIds?: string[] | null},
  ) {
    const fullAccess = input.fullAccess ?? current.fullAccess;
    const permissions = fullAccess ? {} : ((input.permissions ?? current.permissions) as ApiKeyPermissions);
    const domainRestricted = input.domainIds === undefined ? current.domainRestricted : input.domainIds !== null;
    const domainIds =
      input.domainIds === undefined ? current.domains.map(d => d.id) : (input.domainIds ?? []);
    return {fullAccess, permissions, domainRestricted, domainIds};
  }

  public static async update(
    projectId: string,
    keyId: string,
    input: {name?: string; fullAccess?: boolean; permissions?: ApiKeyPermissions; domainIds?: string[] | null},
  ): Promise<ApiKeyMetadata> {
    const current = await this.get(projectId, keyId);
    this.assertUsable(current, 'edited');

    if (input.domainIds) {
      await this.assertDomains(projectId, input.domainIds);
    }

    const next = this.nextScope(current, input);

    const row = await prisma.$transaction(async tx => {
      if (input.domainIds !== undefined) {
        await tx.apiKeyDomain.deleteMany({where: {apiKeyId: keyId}});
        if (input.domainIds?.length) {
          await tx.apiKeyDomain.createMany({data: [...new Set(input.domainIds)].map(domainId => ({apiKeyId: keyId, domainId}))});
        }
      }
      return tx.apiKey.update({
        where: {id: keyId},
        data: {
          name: input.name,
          fullAccess: next.fullAccess,
          permissions: next.permissions as Prisma.InputJsonValue,
          domainRestricted: next.domainRestricted,
        },
        select: METADATA_SELECT,
      });
    });

    await this.invalidate([current.hash]);
    return present(row);
  }

  private static assertUsable(key: ApiKeyMetadata, action: 'edited' | 'rolled' | 'revoked'): void {
    if (key.revokedAt) {
      throw new ConflictError(`This key was revoked and can't be ${action}.`);
    }
    if (action !== 'revoked' && key.replacedById) {
      throw new ConflictError(`This key was already rolled and can't be ${action}. Use its replacement.`);
    }
    if (action !== 'revoked' && key.expiresAt && new Date(key.expiresAt).getTime() <= Date.now()) {
      throw new ConflictError(`This key has expired and can't be ${action}.`);
    }
  }

  /**
   * Replaces a key with a new one that has the same name, access and domains. The old key keeps
   * working until the chosen window ends (never later than it would have anyway). The new key's
   * expiry is the old key's original lifetime, counted from now.
   */
  public static async roll(
    projectId: string,
    keyId: string,
    actor: Actor,
    window: ApiKeyRollWindow,
  ): Promise<{replaced: ApiKeyMetadata; key: ApiKeyWithSecret}> {
    const current = await this.get(projectId, keyId);
    this.assertUsable(current, 'rolled');

    const now = Date.now();
    const lifetime = current.expiresAt ? new Date(current.expiresAt).getTime() - new Date(current.createdAt).getTime() : null;
    const windowEnd = now + API_KEY_ROLL_WINDOW_MS[window];
    const oldExpiry = current.expiresAt ? Math.min(windowEnd, new Date(current.expiresAt).getTime()) : windowEnd;

    const key = generateApiKey();

    const [created, replaced] = await prisma.$transaction(async tx => {
      const created = await tx.apiKey.create({
        data: {
          projectId,
          name: current.name,
          hash: hashApiKey(key),
          lastFour: lastFour(key),
          format: 'V1',
          fullAccess: current.fullAccess,
          permissions: current.permissions as Prisma.InputJsonValue,
          domainRestricted: current.domainRestricted,
          expiresAt: lifetime !== null ? new Date(now + lifetime) : null,
          createdById: actor.id,
          createdByEmail: actor.email,
          domains: current.domains.length ? {create: current.domains.map(d => ({domainId: d.id}))} : undefined,
        },
        select: METADATA_SELECT,
      });

      // Conditional on not being rolled yet, so two rolls racing can't both succeed.
      const {count} = await tx.apiKey.updateMany({
        where: {id: keyId, replacedById: null, revokedAt: null},
        data: {replacedById: created.id, expiresAt: new Date(oldExpiry)},
      });
      if (count !== 1) {
        throw new ConflictError('This key was already rolled or revoked.');
      }

      if (current.format === 'LEGACY') {
        await this.clearLegacySecret(tx, projectId, current.hash);
      }

      const replaced = await tx.apiKey.findUniqueOrThrow({where: {id: keyId}, select: METADATA_SELECT});
      return [created, replaced] as const;
    });

    await this.invalidate([current.hash]);
    return {replaced: present(replaced), key: {...present(created), key}};
  }

  public static async revoke(projectId: string, keyId: string, actor: Actor, reason?: string): Promise<ApiKeyMetadata> {
    const current = await this.get(projectId, keyId);
    this.assertUsable(current, 'revoked');

    const row = await prisma.$transaction(async tx => {
      const {count} = await tx.apiKey.updateMany({
        where: {id: keyId, revokedAt: null},
        data: {revokedAt: new Date(), revokedById: actor.id, revokedByEmail: actor.email, revokeReason: reason || null},
      });
      if (count !== 1) {
        throw new ConflictError("This key was revoked and can't be revoked.");
      }

      if (current.format === 'LEGACY') {
        await this.clearLegacySecret(tx, projectId, current.hash);
      }

      return tx.apiKey.findUniqueOrThrow({where: {id: keyId}, select: METADATA_SELECT});
    });

    await this.invalidate([current.hash]);
    return present(row);
  }

  /**
   * Release A: once the migrated Default key is revoked or rolled, its plaintext copy in
   * projects.secret goes too, so rolling back to an old container can't bring it back.
   */
  private static async clearLegacySecret(tx: Prisma.TransactionClient, projectId: string, hash: string) {
    await tx.$executeRaw`
      UPDATE "projects" SET "secret" = NULL, "updatedAt" = now()
      WHERE "id" = ${projectId} AND "secret" IS NOT NULL
        AND encode(sha256(convert_to("secret", 'UTF8')), 'hex') = ${hash}
    `;
  }

  /**
   * Keys that stop working within `withinDays`, not yet warned about. Rolled keys are left out:
   * their replacement already exists and the roll itself set the date.
   */
  public static async findExpiringUnwarned(withinDays: number, take: number) {
    const now = new Date();
    return prisma.apiKey.findMany({
      where: {
        revokedAt: null,
        replacedById: null,
        expiryWarnedAt: null,
        expiresAt: {gt: now, lte: new Date(now.getTime() + withinDays * 24 * 60 * 60 * 1000)},
      },
      select: {id: true, projectId: true, name: true, expiresAt: true},
      orderBy: {expiresAt: 'asc'},
      take,
    });
  }

}
