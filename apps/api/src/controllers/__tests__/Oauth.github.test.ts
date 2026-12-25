import {randomUUID} from 'node:crypto';

import cookies from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {getPrismaClient} from '../../../../../test/helpers';

// The GitHub settings are read once, when constants.ts is first imported
vi.hoisted(() => {
  process.env.GITHUB_OAUTH_CLIENT = 'plunk-client';
  process.env.GITHUB_OAUTH_SECRET = 'plunk-secret';
});

const {DASHBOARD_URI} = await import('../../app/constants');
const {Github} = await import('../Oauth/Github');
const {OAUTH_STATE_COOKIE} = await import('../Oauth/state');
const {SessionService} = await import('../../services/SessionService');

const app = express();
const controller = new Github();
app.use(cookies());
app.get('/oauth/github/outbound', (req, res) => controller.sendToOutbound(req, res));
app.get('/oauth/github/callback', (req, res) => controller.callback(req, res));

/** Stand in for GitHub: the token endpoint answers `tokenStatus`, the emails endpoint `emails`. */
function mockGithub(emails: unknown, tokenStatus = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === 'https://github.com/login/oauth/access_token') {
        return new Response(JSON.stringify({access_token: 'access', token_type: 'bearer'}), {status: tokenStatus});
      }
      if (url === 'https://api.github.com/user/emails') {
        return new Response(JSON.stringify(emails));
      }
      throw new Error(`Unexpected request to ${url}`);
    }),
  );
}

async function finishFlow() {
  const start = await request(app).get('/oauth/github/outbound');
  const cookie = (start.headers['set-cookie'] as unknown as string[]).find(c =>
    c.startsWith(`${OAUTH_STATE_COOKIE}=`),
  )!;
  const state = new URL(start.headers.location).searchParams.get('state')!;

  return request(app).get('/oauth/github/callback').query({state, code: 'code'}).set('Cookie', cookie.split(';')[0]);
}

const loginMessage = (res: request.Response) => new URL(res.headers.location).searchParams.get('message');

const sessionCookie = (res: request.Response) =>
  ((res.headers['set-cookie'] as unknown as string[] | undefined) ?? []).find(c =>
    c.startsWith(`${SessionService.COOKIE_NAME}=`),
  );

describe('GitHub login', () => {
  const prisma = getPrismaClient();

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('signs in with a verified primary address', async () => {
    const email = `github-${randomUUID()}@example.com`;
    mockGithub([{email, primary: true, verified: true}]);

    const res = await finishFlow();

    expect(res.headers.location).toBe(DASHBOARD_URI);
    expect(sessionCookie(res)).toBeDefined();
    expect((await prisma.user.findUnique({where: {email}}))?.type).toBe('GITHUB_OAUTH');
  });

  it('gives an address with an underscore its own account, not a similar one', async () => {
    const id = randomUUID();
    const existing = `jane.doe-${id}@example.com`;
    mockGithub([{email: existing, primary: true, verified: true}]);
    await finishFlow();

    const similar = `jane_doe-${id}@example.com`;
    mockGithub([{email: similar, primary: true, verified: true}]);
    await finishFlow();

    expect(await prisma.user.findUnique({where: {email: similar}})).not.toBeNull();
  });

  it('refuses a primary address GitHub has not verified', async () => {
    const email = `github-${randomUUID()}@example.com`;
    mockGithub([{email, primary: true, verified: false}]);

    const res = await finishFlow();

    expect(loginMessage(res)).toBe('Verify your email address with GitHub first, then try again');
    expect(sessionCookie(res)).toBeUndefined();
    expect(await prisma.user.findUnique({where: {email}})).toBeNull();
  });

  it('sends the browser back with a message when GitHub answers with an error', async () => {
    mockGithub([], 500);

    const res = await finishFlow();

    expect(loginMessage(res)).toBe('Failed to authenticate with GitHub');
  });
});
