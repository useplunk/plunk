import type {NextFunction, Request, Response} from 'express';
import {hashApiKey} from '@plunk/shared/api-keys';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {ErrorCode, HttpException} from '../../exceptions/index.js';
import {warnExpiringApiKeys} from '../../jobs/api-key-expiry-processor.js';
import {jwt, requireSecretKey} from '../../middleware/auth.js';
import {NtfyService} from '../../services/NtfyService.js';
import {MfaService} from '../../services/MfaService.js';
import {Actions} from '../Actions';
import {Projects} from '../Projects';
import {Users} from '../Users';

// Notices go to real addresses through PLUNK_API_KEY otherwise.
const sendPlatformEmail = vi.hoisted(() => vi.fn());
vi.mock('@plunk/email', async importOriginal => ({
  ...(await importOriginal<typeof import('@plunk/email')>()),
  sendPlatformEmail,
}));

interface Call {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- response JSON read by many assertions
  body: any;
  headers: Record<string, string>;
  error?: HttpException;
}

/** Runs a decorated controller method and waits for it to respond or fail. */
async function call(
  handler: (req: Request, res: Response, next: NextFunction) => unknown,
  {userId, params = {}, body = {}, query = {}, token}: {userId: string; params?: object; body?: object; query?: object; token?: string},
): Promise<Call> {
  const result: Call = {status: 200, body: undefined, headers: {}};
  let done: () => void;
  const finished = new Promise<void>(resolve => (done = resolve));
  const res = {
    locals: {auth: {type: 'jwt', userId}},
    status(code: number) {
      result.status = code;
      return this;
    },
    set(name: string, value: string) {
      result.headers[name] = value;
      return this;
    },
    json(payload: unknown) {
      result.body = payload;
      done();
      return this;
    },
  } as unknown as Response;
  const req = {params, body, query, cookies: {next_token: token ?? jwt.sign(userId)}, headers: {}, method: 'POST'} as unknown as Request;
  handler(req, res, (error?: unknown) => {
    result.error = error as HttpException;
    done();
  });
  await finished;
  return result;
}

describe('API key management', () => {
  const prisma = getPrismaClient();
  const projects = new Projects() as unknown as Record<string, (req: Request, res: Response, next: NextFunction) => unknown>;
  const users = new Users() as unknown as Record<string, (req: Request, res: Response, next: NextFunction) => unknown>;
  let projectId: string;
  let adminId: string;
  let memberId: string;

  beforeEach(async () => {
    vi.spyOn(NtfyService, 'notifyProjectSecurityChange').mockResolvedValue();
    const {user, project} = await factories.createUserWithProject();
    projectId = project.id;
    adminId = user.id;
    const member = await factories.createUser();
    await prisma.membership.create({data: {userId: member.id, projectId, role: 'MEMBER'}});
    memberId = member.id;
  });

  async function enableMfa(userId: string) {
    await prisma.mfaFactor.create({data: {userId, type: 'TOTP', secret: 'x', verifiedAt: new Date()}});
  }

  it('creates a key, returns it once with no-store, and stores only its hash', async () => {
    const res = await call(projects.createApiKey!, {userId: adminId, params: {id: projectId}, body: {name: 'Production'}});

    expect(res.status).toBe(201);
    expect(res.headers['Cache-Control']).toBe('no-store');
    const {key, id} = res.body.data;
    expect(key).toMatch(/^sk_plunk_/);

    const row = await prisma.apiKey.findUnique({where: {id}});
    expect(row).toMatchObject({hash: hashApiKey(key), lastFour: key.slice(-4), fullAccess: true, format: 'V1'});

    const list = await call(projects.listApiKeys!, {userId: memberId, params: {id: projectId}});
    expect(JSON.stringify(list.body)).not.toContain(key);
    expect(JSON.stringify(list.body)).not.toContain(row!.hash);
    expect(list.body.data.counts.active).toBe(2); // the factory's Default key plus this one

    await vi.waitFor(() => expect(sendPlatformEmail).toHaveBeenCalled());
  });

  it('lets members read the list but refuses their writes', async () => {
    const list = await call(projects.listApiKeys!, {userId: memberId, params: {id: projectId}});
    expect(list.body.data.keys).toHaveLength(1);

    const created = await call(projects.createApiKey!, {userId: memberId, params: {id: projectId}, body: {name: 'x'}});
    expect(created.error?.code).toBe(403);

    const [key] = list.body.data.keys;
    const revoked = await call(projects.revokeApiKey!, {userId: memberId, params: {id: projectId, keyId: key.id}});
    expect(revoked.error?.code).toBe(403);
  });

  it('refuses limits to unverified or foreign domains, and more than 50 active keys', async () => {
    const unverified = await factories.createDomain({projectId, domain: 'unverified.com', verified: false});
    const bad = await call(projects.createApiKey!, {
      userId: adminId,
      params: {id: projectId},
      body: {name: 'x', domainIds: [unverified.id]},
    });
    expect(bad.error?.code).toBe(400);

    for (let i = 0; i < 49; i++) {
      await factories.createApiKey({projectId});
    }
    const over = await call(projects.createApiKey!, {userId: adminId, params: {id: projectId}, body: {name: 'one too many'}});
    expect(over.error?.code).toBe(409);
  });

  describe('step-up', () => {
    it('asks a 2FA user for a code, and honours it for this session for five minutes', async () => {
      await enableMfa(adminId);
      const token = jwt.sign(adminId);

      const refused = await call(projects.createApiKey!, {userId: adminId, token, params: {id: projectId}, body: {name: 'x'}});
      expect(refused.error?.errorCode).toBe(ErrorCode.STEP_UP_REQUIRED);

      vi.spyOn(MfaService, 'verifySecondFactor').mockResolvedValueOnce({ok: true, method: 'totp'});
      const stepUp = await call(users.stepUp!, {userId: adminId, token, body: {code: '123456'}});
      expect(new Date(stepUp.body.expiresAt).getTime()).toBeGreaterThan(Date.now());

      const created = await call(projects.createApiKey!, {userId: adminId, token, params: {id: projectId}, body: {name: 'x'}});
      expect(created.status).toBe(201);

      // Another session of the same user does not inherit the window
      const other = await call(projects.createApiKey!, {
        userId: adminId,
        token: jwt.sign(adminId) + ' ',
        params: {id: projectId},
        body: {name: 'y'},
      });
      expect(other.error?.errorCode).toBe(ErrorCode.STEP_UP_REQUIRED);
    });

    it('emails the user when a recovery code confirms a change, and not for an authenticator code', async () => {
      await enableMfa(adminId);
      sendPlatformEmail.mockClear();

      vi.spyOn(MfaService, 'verifySecondFactor').mockResolvedValueOnce({ok: true, method: 'totp'});
      await call(users.stepUp!, {userId: adminId, body: {code: '123456'}});
      expect(sendPlatformEmail).not.toHaveBeenCalled();

      vi.spyOn(MfaService, 'verifySecondFactor').mockResolvedValueOnce({ok: true, method: 'recovery'});
      await call(users.stepUp!, {userId: adminId, body: {code: 'abcde-fghjk'}});
      expect(sendPlatformEmail).toHaveBeenCalledTimes(1);
      expect(sendPlatformEmail.mock.calls[0]![1]).toBe('A recovery code was used to confirm a change');
    });

    it('rejects a wrong code', async () => {
      await enableMfa(adminId);
      vi.spyOn(MfaService, 'verifySecondFactor').mockResolvedValueOnce({ok: false});
      const res = await call(users.stepUp!, {userId: adminId, body: {code: '000000'}});
      expect(res.error?.code).toBe(400);
    });

    it('needs a code for widening edits but not for narrowing ones', async () => {
      await enableMfa(adminId);
      const key = await factories.createApiKey({projectId, fullAccess: false, permissions: {emails: 'read'}});

      const narrow = await call(projects.updateApiKey!, {
        userId: adminId,
        params: {id: projectId, keyId: key.id},
        body: {name: 'Renamed', permissions: {emails: 'read'}, fullAccess: false},
      });
      expect(narrow.status).toBe(200);

      const wide = await call(projects.updateApiKey!, {
        userId: adminId,
        params: {id: projectId, keyId: key.id},
        body: {fullAccess: false, permissions: {emails: 'write'}},
      });
      expect(wide.error?.errorCode).toBe(ErrorCode.STEP_UP_REQUIRED);
    });

    it('applies to adding a member and promoting one to admin', async () => {
      await enableMfa(adminId);
      const other = await factories.createUser();

      const add = await call(projects.addMember!, {userId: adminId, params: {id: projectId}, body: {email: other.email}});
      expect(add.error?.errorCode).toBe(ErrorCode.STEP_UP_REQUIRED);

      const promote = await call(projects.updateMemberRole!, {
        userId: adminId,
        params: {id: projectId, userId: memberId},
        body: {role: 'ADMIN'},
      });
      expect(promote.error?.errorCode).toBe(ErrorCode.STEP_UP_REQUIRED);
    });
  });

  it('rolls a key: same settings, overlap window, and refuses a second roll', async () => {
    const domain = await factories.createDomain({projectId, domain: 'a.com', verified: true});
    const old = await factories.createApiKey({
      projectId,
      name: 'Billing',
      fullAccess: false,
      permissions: {emails: 'write'},
      domainIds: [domain.id],
      expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
    });

    const res = await call(projects.rollApiKey!, {
      userId: adminId,
      params: {id: projectId, keyId: old.id},
      body: {oldKeyExpiresIn: '1h'},
    });

    expect(res.headers['Cache-Control']).toBe('no-store');
    const {key, replaced} = res.body.data;
    expect(key).toMatchObject({name: 'Billing', fullAccess: false, permissions: {emails: 'write'}, domainRestricted: true});
    expect(key.domains).toEqual([{id: domain.id, domain: 'a.com'}]);
    expect(replaced.replacedById).toBe(key.id);
    expect(new Date(replaced.expiresAt).getTime()).toBeLessThanOrEqual(Date.now() + 3600_000);
    // The new key's lifetime is the original 30 days, counted from now
    expect(new Date(key.expiresAt).getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 3600 * 1000);

    const again = await call(projects.rollApiKey!, {userId: adminId, params: {id: projectId, keyId: old.id}, body: {}});
    expect(again.error?.code).toBe(409);
  });

  it('rolling with "now" stops the old key on the next request', async () => {
    const old = await factories.createApiKey({projectId});
    const req = {headers: {authorization: `Bearer ${old.key}`}, method: 'GET'} as unknown as Request;
    const next = vi.fn();
    await requireSecretKey(req, {locals: {}} as unknown as Response, next); // warms the cache
    expect(next).toHaveBeenCalledWith();

    await call(projects.rollApiKey!, {userId: adminId, params: {id: projectId, keyId: old.id}, body: {oldKeyExpiresIn: 'now'}});

    const after = vi.fn();
    await requireSecretKey(req, {locals: {}} as unknown as Response, after);
    expect((after.mock.calls[0]![0] as HttpException).errorCode).toBe(ErrorCode.API_KEY_EXPIRED);
  });

  it('revokes with who and why, and clears the legacy secret when it is the Default key', async () => {
    const defaultKey = await prisma.apiKey.findFirstOrThrow({where: {projectId, format: 'LEGACY'}});

    const res = await call(projects.revokeApiKey!, {
      userId: adminId,
      params: {id: projectId, keyId: defaultKey.id},
      body: {reason: 'Leaked in a log'},
    });

    expect(res.body.data).toMatchObject({revokeReason: 'Leaked in a log'});
    expect(res.body.data.revokedByEmail).toMatch(/@test\.com$/);
    const project = await prisma.project.findUnique({where: {id: projectId}});
    expect(project?.secret).toBeNull();

    const twice = await call(projects.revokeApiKey!, {userId: adminId, params: {id: projectId, keyId: defaultKey.id}});
    expect(twice.error?.code).toBe(409);

    const inactive = await call(projects.listApiKeys!, {userId: adminId, params: {id: projectId}, query: {status: 'revoked'}});
    expect(inactive.body.data.keys.map((k: {id: string}) => k.id)).toEqual([defaultKey.id]);
  });

  it('does not touch the legacy secret when another key is revoked', async () => {
    const key = await factories.createApiKey({projectId});
    await call(projects.revokeApiKey!, {userId: adminId, params: {id: projectId, keyId: key.id}});
    const project = await prisma.project.findUnique({where: {id: projectId}});
    expect(project?.secret).not.toBeNull();
  });

  it('rolls the public key immediately', async () => {
    const before = await prisma.project.findUniqueOrThrow({where: {id: projectId}});
    const res = await call(projects.rollPublicKey!, {userId: adminId, params: {id: projectId}});
    expect(res.body.data.public).toMatch(/^pk_/);
    expect(res.body.data.public).not.toBe(before.public);
    expect(res.body.data.secret).toBeUndefined();
  });

  it('warns admins once about keys expiring within 7 days, skipping rolled keys', async () => {
    const soon = await factories.createApiKey({projectId, name: 'Soon', expiresAt: new Date(Date.now() + 3 * 24 * 3600 * 1000)});
    await factories.createApiKey({projectId, name: 'Later', expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000)});
    const replacement = await factories.createApiKey({projectId});
    const rolled = await factories.createApiKey({projectId, expiresAt: new Date(Date.now() + 3600_000)});
    await prisma.apiKey.update({where: {id: rolled.id}, data: {replacedById: replacement.id}});

    sendPlatformEmail.mockClear();
    expect(await warnExpiringApiKeys()).toEqual({keys: 1, projects: 1});
    expect(await warnExpiringApiKeys()).toEqual({keys: 0, projects: 0});

    expect((await prisma.apiKey.findUnique({where: {id: soon.id}}))?.expiryWarnedAt).not.toBeNull();
    expect(sendPlatformEmail).toHaveBeenCalledTimes(1); // one admin in this project
  });
});

describe('/v1/send and marketing consent', () => {
  /** Runs Actions.send as a key with these permissions; resolves with the error it passed on, if any. */
  async function sendAs(permissions: Record<string, 'read' | 'write'>, body: object) {
    const {project} = await factories.createUserWithProject();
    const res = {
      locals: {auth: {type: 'apiKey', projectId: project.id, apiKeyId: 'k', permissions: {fullAccess: false, permissions}}},
      status() {
        return this;
      },
      set() {
        return this;
      },
      json() {
        return this;
      },
    } as unknown as Response;
    const req = {body, headers: {}, method: 'POST'} as unknown as Request;
    return new Promise<HttpException | undefined>(resolve => {
      void new Actions().send(req, res, error => resolve(error as HttpException | undefined));
    });
  }

  const message = {to: 'ada@example.com', from: 'hi@example.com', subject: 'Hi', body: '<p>Hi</p>'};

  it('needs contacts: write to set subscribed', async () => {
    const error = await sendAs({emails: 'write'}, {...message, subscribed: true});
    expect(error?.errorCode).toBe(ErrorCode.API_KEY_PERMISSION_DENIED);
    expect(error?.message).toBe('This API key needs contacts: write.');
  });

  it('does not ask for it when subscribed is left out, or when the key has it', async () => {
    // These fail later, on the unverified sender, which shows the consent check let them through.
    for (const [permissions, body] of [
      [{emails: 'write'}, message],
      [{emails: 'write', contacts: 'write'}, {...message, subscribed: true}],
    ] as const) {
      const error = await sendAs(permissions, body);
      expect(error?.errorCode).not.toBe(ErrorCode.API_KEY_PERMISSION_DENIED);
    }
  });
});
