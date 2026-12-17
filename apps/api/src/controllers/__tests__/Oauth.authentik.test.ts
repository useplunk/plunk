import {randomUUID} from 'node:crypto';

import cookies from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';

const AUTHORIZE_URL = 'https://auth.example.com/application/o/authorize/';
const TOKEN_URL = 'https://auth.example.com/application/o/token/';
const USERINFO_URL = 'https://auth.example.com/application/o/userinfo/';

// The Authentik settings are read once, when constants.ts is first imported
vi.hoisted(() => {
  process.env.AUTHENTIK_OAUTH_URL = 'https://auth.example.com/';
  process.env.AUTHENTIK_OAUTH_CLIENT = 'plunk-client';
  process.env.AUTHENTIK_OAUTH_SECRET = 'plunk-secret';
});

const {API_URI, DASHBOARD_URI} = await import('../../app/constants');
const {Authentik} = await import('../Oauth/Authentik');
const {OAUTH_STATE_COOKIE} = await import('../Oauth/state');
const {SessionService} = await import('../../services/SessionService');

function createApp() {
  const app = express();
  const controller = new Authentik();

  app.use(cookies());
  app.get('/oauth/authentik/outbound', (req, res) => controller.sendToOutbound(req, res));
  app.get('/oauth/authentik/callback', (req, res, next) => controller.callback(req, res, next));

  return app;
}

const app = createApp();

/**
 * Stand in for Authentik: the token endpoint and the userinfo endpoint, answering with `userInfo` for any code
 */
function mockAuthentik(userInfo: Record<string, unknown>, token: Record<string, unknown> = {access_token: 'access'}) {
  const fetchMock = vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    const answers: Record<string, unknown> = {[TOKEN_URL]: token, [USERINFO_URL]: userInfo};

    if (!(url in answers)) {
      throw new Error(`Unexpected request to ${url}`);
    }

    return {ok: true, json: async () => answers[url]} as Response;
  });

  vi.stubGlobal('fetch', fetchMock);

  return fetchMock;
}

async function startFlow() {
  const res = await request(app).get('/oauth/authentik/outbound');
  const cookie = (res.headers['set-cookie'] as unknown as string[]).find(c => c.startsWith(`${OAUTH_STATE_COOKIE}=`))!;
  const location = new URL(res.headers.location);

  return {location, state: location.searchParams.get('state')!, cookie: cookie.split(';')[0]};
}

async function finishFlow() {
  const {state, cookie} = await startFlow();

  return request(app).get('/oauth/authentik/callback').query({state, code: 'code'}).set('Cookie', cookie);
}

function sessionCookie(res: request.Response) {
  const cookiesSet = (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];

  return cookiesSet.find(c => c.startsWith(`${SessionService.COOKIE_NAME}=`));
}

/**
 * A fresh address for each test: user lookups are cached in Redis, which outlives the database cleanup
 */
function uniqueEmail() {
  return `authentik-${randomUUID()}@example.com`;
}

/**
 * The message the login page is asked to show, when the callback sent the browser back to it
 */
function loginMessage(res: request.Response) {
  const location = new URL(res.headers.location);

  expect(`${location.origin}${location.pathname}`).toBe(`${DASHBOARD_URI}/auth/login`);

  return location.searchParams.get('message');
}

describe('Authentik login', () => {
  const prisma = getPrismaClient();

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the browser to Authentik', async () => {
    const {location, state} = await startFlow();

    expect(`${location.origin}${location.pathname}`).toBe(AUTHORIZE_URL);
    expect(location.searchParams.get('response_type')).toBe('code');
    expect(location.searchParams.get('client_id')).toBe('plunk-client');
    expect(location.searchParams.get('scope')).toBe('openid email');
    expect(location.searchParams.get('redirect_uri')).toBe(`${API_URI}/oauth/authentik/callback`);
    expect(state).toMatch(/^[0-9a-f]{64}$/);
  });

  it('creates the user on a first sign-in and starts a session', async () => {
    const email = uniqueEmail();
    const fetchMock = mockAuthentik({email});

    const res = await finishFlow();
    const user = await prisma.user.findUnique({where: {email}});

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(DASHBOARD_URI);
    expect(sessionCookie(res)).toBeDefined();
    expect(user?.type).toBe('AUTHENTIK_OAUTH');
    expect(user?.emailVerified).toBe(true);

    const tokenCall = fetchMock.mock.calls.find(([url]) => String(url) === TOKEN_URL)!;
    const body = (tokenCall[1] as RequestInit).body as URLSearchParams;

    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('code')).toBe('code');
    expect(body.get('client_secret')).toBe('plunk-secret');

    const userInfoCall = fetchMock.mock.calls.find(([url]) => String(url) === USERINFO_URL)!;

    expect((userInfoCall[1] as RequestInit).headers).toEqual({Authorization: 'Bearer access'});
  });

  it('signs an existing Authentik user in without creating another', async () => {
    const email = uniqueEmail();

    mockAuthentik({email});

    await finishFlow();
    const res = await finishFlow();

    expect(sessionCookie(res)).toBeDefined();
    expect(await prisma.user.count({where: {email}})).toBe(1);
  });

  it('does not sign in to an account that uses a password', async () => {
    const existing = await factories.createUser({email: uniqueEmail()});

    mockAuthentik({email: existing.email});

    const res = await finishFlow();

    expect(loginMessage(res)).toBe('You used another form of authentication');
    expect(sessionCookie(res)).toBeUndefined();
  });

  it('refuses a user Authentik returns no email for', async () => {
    mockAuthentik({sub: 'abc'});

    const res = await finishFlow();

    expect(loginMessage(res)).toBe('Failed to retrieve email from Authentik');
    expect(sessionCookie(res)).toBeUndefined();
  });

  it('refuses a code Authentik does not exchange', async () => {
    mockAuthentik({email: uniqueEmail()}, {error: 'invalid_grant'});

    const res = await finishFlow();

    expect(loginMessage(res)).toBe('Failed to authenticate with Authentik');
  });

  it('rejects a callback that did not start in this browser', async () => {
    const email = uniqueEmail();

    mockAuthentik({email});

    const {state} = await startFlow();
    const res = await request(app).get('/oauth/authentik/callback').query({state, code: 'code'});

    expect(loginMessage(res)).toBe('Invalid OAuth state, please try again');
    expect(await prisma.user.findUnique({where: {email}})).toBeNull();
  });
});
