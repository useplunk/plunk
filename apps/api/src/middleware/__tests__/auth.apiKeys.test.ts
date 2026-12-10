import type {NextFunction, Request, Response} from 'express';
import {hashApiKey} from '@plunk/shared/api-keys';
import {describe, expect, it, vi} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {redis} from '../../database/redis.js';
import {ErrorCode, HttpException} from '../../exceptions/index.js';
import {ApiKeyService} from '../../services/ApiKeyService.js';
import {Keys} from '../../services/keys.js';
import {requireAuth, requireSecretKey} from '../auth.js';

async function run(key: string, method = 'POST', middleware = requireSecretKey) {
  const req = {headers: {authorization: `Bearer ${key}`}, method, cookies: {}} as unknown as Request;
  const res = {locals: {}} as unknown as Response;
  const next = vi.fn() as unknown as NextFunction;

  await middleware(req, res, next);

  const arg = vi.mocked(next).mock.calls[0]?.[0] as unknown;
  return {res, error: arg instanceof HttpException ? arg : undefined, passed: arg === undefined};
}

describe('secret key authentication', () => {
  const prisma = getPrismaClient();

  it('accepts a V1 key and exposes its scope on res.locals.auth', async () => {
    const project = await factories.createProject();
    const domain = await factories.createDomain({projectId: project.id, verified: true});
    const apiKey = await factories.createApiKey({
      projectId: project.id,
      fullAccess: false,
      permissions: {emails: 'write'},
      domainIds: [domain.id],
    });

    const {res, passed} = await run(apiKey.key);

    expect(passed).toBe(true);
    expect(res.locals.auth).toEqual({
      type: 'apiKey',
      projectId: project.id,
      apiKeyId: apiKey.id,
      permissions: {fullAccess: false, permissions: {emails: 'write'}},
      domainRestriction: {domainIds: [domain.id]},
    });
  });

  it('accepts a migrated legacy key through requireAuth', async () => {
    const project = await factories.createProject();

    const {res, passed} = await run(project.secret, 'GET', requireAuth);

    expect(passed).toBe(true);
    expect(res.locals.auth.projectId).toBe(project.id);
    expect(res.locals.auth.permissions).toEqual({fullAccess: true, permissions: {}});
    expect(res.locals.auth.domainRestriction).toBeNull();
  });

  it('rejects an unknown key', async () => {
    const {error} = await run('sk_plunk_' + 'A'.repeat(49));
    expect(error?.code).toBe(401);
    expect(error?.errorCode).toBe(ErrorCode.INVALID_API_KEY);
  });

  it('rejects a sk_plunk_ key with a bad checksum without a database lookup', async () => {
    const project = await factories.createProject();
    const {key} = await factories.createApiKey({projectId: project.id});
    const tampered = key.slice(0, -1) + (key.endsWith('a') ? 'b' : 'a');
    const lookup = vi.spyOn(ApiKeyService as unknown as {lookup: () => Promise<unknown>}, 'lookup');

    const {error} = await run(tampered);

    expect(error?.errorCode).toBe(ErrorCode.INVALID_API_KEY);
    expect(lookup).not.toHaveBeenCalled();
  });

  it('rejects a public key', async () => {
    const project = await factories.createProject();
    const {error} = await run(project.public);
    expect(error?.code).toBe(401);
    expect(error?.errorCode).toBe(ErrorCode.INVALID_API_KEY);
  });

  it('rejects a revoked key', async () => {
    const project = await factories.createProject();
    const {key} = await factories.createApiKey({projectId: project.id, revokedAt: new Date()});

    const {error} = await run(key);

    expect(error?.code).toBe(401);
    expect(error?.errorCode).toBe(ErrorCode.API_KEY_REVOKED);
  });

  it('rejects an expired key', async () => {
    const project = await factories.createProject();
    const {key} = await factories.createApiKey({projectId: project.id, expiresAt: new Date(Date.now() - 1000)});

    const {error} = await run(key);

    expect(error?.errorCode).toBe(ErrorCode.API_KEY_EXPIRED);
    expect(error?.message).toContain('expired on');
  });

  it('keeps a rolled key working inside its window and explains the roll after it', async () => {
    const project = await factories.createProject();
    const replacement = await factories.createApiKey({projectId: project.id});
    const inWindow = await factories.createApiKey({projectId: project.id, expiresAt: new Date(Date.now() + 60_000)});
    await prisma.apiKey.update({where: {id: inWindow.id}, data: {replacedById: replacement.id}});

    expect((await run(inWindow.key)).passed).toBe(true);

    const other = await factories.createApiKey({projectId: project.id});
    const pastWindow = await factories.createApiKey({projectId: project.id, expiresAt: new Date(Date.now() - 1000)});
    await prisma.apiKey.update({where: {id: pastWindow.id}, data: {replacedById: other.id}});

    const {error} = await run(pastWindow.key);
    expect(error?.errorCode).toBe(ErrorCode.API_KEY_EXPIRED);
    expect(error?.message).toContain('This key was replaced on');
  });

  it('lets a disabled project read but not write', async () => {
    const project = await factories.createProject({disabled: true});
    const {key} = await factories.createApiKey({projectId: project.id});

    expect((await run(key, 'GET', requireAuth)).passed).toBe(true);

    const {error, res} = await run(key, 'POST', requireAuth);
    expect(error?.errorCode).toBe(ErrorCode.PROJECT_DISABLED);
    // Still attributed, so the refused request is logged against the project and key
    expect(res.locals.auth.projectId).toBe(project.id);
  });

  it('refuses a key on the next request once its cache entry is cleared on revoke', async () => {
    const project = await factories.createProject();
    const apiKey = await factories.createApiKey({projectId: project.id});

    expect((await run(apiKey.key)).passed).toBe(true);
    expect(await redis.exists(Keys.ApiKey.hash(hashApiKey(apiKey.key)))).toBe(1);

    await prisma.apiKey.update({where: {id: apiKey.id}, data: {revokedAt: new Date()}});
    // Without invalidation the cached entry would keep it working for up to a minute
    expect((await run(apiKey.key)).passed).toBe(true);

    await ApiKeyService.invalidate([hashApiKey(apiKey.key)]);
    expect((await run(apiKey.key)).error?.errorCode).toBe(ErrorCode.API_KEY_REVOKED);
  });

  it('never stores the plaintext key in a Redis key name', async () => {
    const project = await factories.createProject();
    const {key} = await factories.createApiKey({projectId: project.id});
    await run(key);

    const names = await redis.keys('*');
    expect(names.some(name => name.includes(key))).toBe(false);
  });

  it('writes lastUsedAt at most once per throttle window', async () => {
    const project = await factories.createProject();
    const apiKey = await factories.createApiKey({projectId: project.id});

    await run(apiKey.key);
    const first = await vi.waitFor(async () => {
      const row = await prisma.apiKey.findUnique({where: {id: apiKey.id}});
      expect(row?.lastUsedAt).not.toBeNull();
      return row!.lastUsedAt!.getTime();
    });

    await run(apiKey.key);
    await run(apiKey.key);
    await new Promise(resolve => setTimeout(resolve, 100));

    const row = await prisma.apiKey.findUnique({where: {id: apiKey.id}});
    expect(row!.lastUsedAt!.getTime()).toBe(first);
    expect(await redis.ttl(Keys.ApiKey.used(apiKey.id))).toBeGreaterThan(0);
  });

  it('refuses an old-format key that has no row', async () => {
    const {error} = await run(`sk_${'f'.repeat(64)}`);

    expect(error?.code).toBe(401);
    expect(error?.errorCode).toBe(ErrorCode.INVALID_API_KEY);
  });
});
