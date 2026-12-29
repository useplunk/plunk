import {createHash, randomBytes} from 'node:crypto';
import type {Server as HttpServer} from 'node:http';

import cookies from 'cookie-parser';
import type {NextFunction, Request, Response} from 'express';
import {json} from 'express';
import {ZodError} from 'zod';
import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';

// Read once by constants.ts, so they have to be set before anything imports it
const PORT = vi.hoisted(() => {
  const port = 18080 + Number(process.env.VITEST_POOL_ID ?? 1);
  process.env.PORT = String(port);
  process.env.MCP_URI = `http://localhost:${port}`;
  return port;
});

vi.mock('@plunk/email', async importOriginal => ({
  ...(await importOriginal<typeof import('@plunk/email')>()),
  sendPlatformEmail: vi.fn().mockResolvedValue(undefined),
}));

import {sendPlatformEmail} from '@plunk/email';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {DASHBOARD_URI} from '../../app/constants.js';
import {Campaigns} from '../../controllers/Campaigns.js';
import {Contacts} from '../../controllers/Contacts.js';
import {Domains} from '../../controllers/Domains.js';
import {McpConsent} from '../../controllers/McpConsent.js';
import {Projects} from '../../controllers/Projects.js';
import {Users} from '../../controllers/Users.js';
import {redis} from '../../database/redis.js';
import {DomainService} from '../../services/DomainService.js';
import {HttpException} from '../../exceptions/index.js';
import {cleanUpMcp} from '../../jobs/mcp-cleanup-processor.js';
import {McpConnectionService} from '../../services/McpConnectionService.js';
import {SessionService} from '../../services/SessionService.js';
import {serveMcp} from '../index.js';
import {Server} from '../../utils/routing.js';

const prisma = getPrismaClient();
const BASE = `http://localhost:${PORT}`;
const CALLBACK = 'https://app.example.com/callback';

class TestServer extends Server {
  public constructor() {
    super();
    this.app.use(serveMcp());
    this.app.use(json());
    this.app.use(cookies());
    this.addControllers([new Campaigns(), new Contacts(), new Domains(), new McpConsent(), new Projects(), new Users()]);
    this.app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
      const status = error instanceof HttpException ? error.code : error instanceof ZodError ? 422 : 500;
      res.status(status).json({error: {message: error.message}});
    });
  }
}

let server: HttpServer;
beforeAll(async () => {
  await new Promise<void>(resolve => {
    server = new TestServer().app.listen(PORT, resolve);
  });
});
afterAll(() => new Promise(resolve => server.close(resolve)));
afterEach(() => {
  vi.restoreAllMocks();
});
beforeEach(async () => {
  const keys = await redis.keys('mcp:*');
  if (keys.length > 0) await redis.del(...keys);
});

/** Follows the flow the way one browser does: cookies kept per path, redirects read rather than followed. */
class Browser {
  private readonly jar = new Map<string, {value: string; path: string}>();

  public constructor(userId?: string) {
    if (userId) this.jar.set(SessionService.COOKIE_NAME, {value: SessionService.sign(userId), path: '/'});
  }

  public async fetch(url: string, init: RequestInit = {}) {
    const {pathname} = new URL(url, BASE);
    const cookie = [...this.jar]
      .filter(([, c]) => pathname.startsWith(c.path))
      .map(([name, c]) => `${name.split('@')[0]}=${c.value}`)
      .join('; ');
    const res = await fetch(new URL(url, BASE), {
      ...init,
      redirect: 'manual',
      headers: {Accept: 'text/html', Cookie: cookie, ...init.headers},
    });

    for (const header of res.headers.getSetCookie()) {
      const [pair = '', ...attributes] = header.split('; ');
      const at = pair.indexOf('=');
      const path = attributes.find(a => a.toLowerCase().startsWith('path='))?.slice(5) ?? '/';
      this.jar.set(`${pair.slice(0, at)}@${path}`, {value: pair.slice(at + 1), path});
    }

    return res;
  }

  public post(url: string, body: unknown = {}) {
    return this.fetch(url, {
      method: 'POST',
      headers: {'Accept': 'application/json', 'Content-Type': 'application/json'},
      body: JSON.stringify(body),
    });
  }
}

async function register(metadata: Record<string, unknown> = {}): Promise<string> {
  const res = await fetch(`${BASE}/mcp/oauth/register`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      client_name: 'Test app',
      redirect_uris: [CALLBACK],
      token_endpoint_auth_method: 'none',
      ...metadata,
    }),
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as {client_id: string}).client_id;
}

async function startRequest(browser: Browser, clientId: string, params: Record<string, string> = {}) {
  const verifier = randomBytes(32).toString('base64url');
  const query = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: CALLBACK,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    state: 'state-1',
    ...params,
  });
  const res = await browser.fetch(`/mcp/oauth/authorize?${query}`);
  const location = res.headers.get('location') ?? '';
  return {verifier, location, path: location.startsWith('http') ? new URL(location).pathname : location};
}

const token = (body: Record<string, string>) =>
  fetch(`${BASE}/mcp/oauth/token`, {method: 'POST', body: new URLSearchParams(body)});

const FULL_ACCESS = {allProjects: true, projectIds: [], readOnly: false, canCreateProjects: true};

interface Tokens {
  access_token: string;
  refresh_token: string;
}

async function connect(userId: string, access: Record<string, unknown> = FULL_ACCESS) {
  const browser = new Browser(userId);
  const clientId = await register();
  const {verifier, path} = await startRequest(browser, clientId);
  const approved = await browser.post(`${path}/approve`, access);
  expect(approved.status).toBe(200);

  const {redirectTo} = (await approved.json()) as {redirectTo: string};
  const callback = new URL((await browser.fetch(redirectTo)).headers.get('location') ?? '');
  expect(callback.origin + callback.pathname).toBe(CALLBACK);
  expect(callback.searchParams.get('state')).toBe('state-1');
  expect(callback.searchParams.get('iss')).toBe(BASE);

  const exchange = {
    grant_type: 'authorization_code',
    code: callback.searchParams.get('code') ?? '',
    redirect_uri: CALLBACK,
    client_id: clientId,
    code_verifier: verifier,
  };
  const res = await token(exchange);
  expect(res.status).toBe(200);
  return {clientId, exchange, ...((await res.json()) as Tokens)};
}

async function rpc(accessToken: string | null, method: string, params: Record<string, unknown> = {}) {
  const res = await fetch(`${BASE}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
      ...(accessToken ? {Authorization: `Bearer ${accessToken}`} : {}),
    },
    body: JSON.stringify({jsonrpc: '2.0', id: 1, method, params}),
  });
  const text = await res.text();
  const data = text.startsWith('{') ? text : (/^data: (.*)$/m.exec(text)?.[1] ?? '{}');
  return {res, body: JSON.parse(data) as {result?: Record<string, unknown>; error?: {message: string}}};
}

async function call(accessToken: string, name: string, args: Record<string, unknown> = {}) {
  const {body} = await rpc(accessToken, 'tools/call', {name, arguments: args});
  const content = (body.result?.content ?? []) as {text: string}[];
  return {isError: Boolean(body.result?.isError ?? body.error), text: content.map(c => c.text).join('\n')};
}

async function member(role: 'OWNER' | 'ADMIN' | 'MEMBER' = 'OWNER') {
  const user = await factories.createUser();
  const project = await factories.createProject();
  await prisma.membership.create({data: {userId: user.id, projectId: project.id, role}});
  return {user, project};
}

describe('discovery', () => {
  it('tells an app without a token where to sign in', async () => {
    const {res} = await rpc(null, 'tools/list');
    expect(res.status).toBe(401);

    const metadataUrl = /resource_metadata="([^"]+)"/.exec(res.headers.get('www-authenticate') ?? '')?.[1];
    const resource = (await (await fetch(metadataUrl!)).json()) as Record<string, unknown>;
    expect(resource).toMatchObject({resource: `${BASE}/mcp`, authorization_servers: [BASE], scopes_supported: ['mcp']});

    const issuer = await (await fetch(`${BASE}/.well-known/oauth-authorization-server`)).json();
    expect(issuer).toMatchObject({
      issuer: BASE,
      authorization_endpoint: `${BASE}/mcp/oauth/authorize`,
      token_endpoint: `${BASE}/mcp/oauth/token`,
      registration_endpoint: `${BASE}/mcp/oauth/register`,
      client_id_metadata_document_supported: true,
      code_challenge_methods_supported: ['S256'],
    });
    expect((issuer as {token_endpoint_auth_methods_supported: string[]}).token_endpoint_auth_methods_supported).toContain(
      'none',
    );
    // Only advertise what the endpoint supports: apps that see these use them, and would fail
    expect(issuer).not.toHaveProperty('pushed_authorization_request_endpoint');
    expect(issuer).not.toHaveProperty('dpop_signing_alg_values_supported');
  });

  it('is served on its own host only', async () => {
    const res = await fetch(`http://127.0.0.1:${PORT}/mcp`, {method: 'POST'});
    expect(res.status).toBe(404);
  });
});

describe('connecting an app', () => {
  it('shows who is asking and where the access goes', async () => {
    const {user} = await member();
    const browser = new Browser(user.id);
    const {path} = await startRequest(browser, await register({client_name: 'Evil\u202Egpj \nApp'}));

    expect((await browser.fetch(path)).headers.get('location')).toBe(
      `${DASHBOARD_URI}/connect/${path.split('/').pop()}`,
    );
    expect(await (await browser.fetch(`${path}/details`)).json()).toEqual({
      name: 'Evilgpj App',
      verifiedHost: null,
      redirectHost: 'app.example.com',
    });
  });

  it('accepts any port for an app on the user’s computer, and only there', async () => {
    const {user} = await member();
    const local = await register({redirect_uris: ['http://localhost/callback', 'http://127.0.0.1/callback']});
    const ok = await startRequest(new Browser(user.id), local, {redirect_uri: 'http://localhost:53111/callback'});
    expect(ok.path).toContain('/mcp/oauth/interaction/');

    const other = await startRequest(new Browser(user.id), local, {redirect_uri: 'https://evil.example/callback'});
    expect(other.location).toBe(`${DASHBOARD_URI}/connect/failed`);
  });

  it('cannot be approved from another browser than the one that asked', async () => {
    const {user: victim} = await member();
    const {path} = await startRequest(new Browser(), await register());

    expect((await new Browser(victim.id).post(`${path}/approve`, FULL_ACCESS)).status).toBe(404);
    expect(await prisma.mcpConnection.count()).toBe(0);
  });

  it('needs a signed-in user, and only offers projects they are in', async () => {
    const anonymous = new Browser();
    const pending = await startRequest(anonymous, await register());
    expect((await anonymous.post(`${pending.path}/approve`, FULL_ACCESS)).status).toBe(401);

    const {user} = await member();
    const foreign = await factories.createProject();
    const browser = new Browser(user.id);
    const {path} = await startRequest(browser, await register());
    const res = await browser.post(`${path}/approve`, {...FULL_ACCESS, allProjects: false, projectIds: [foreign.id]});
    expect(res.status).toBe(400);
  });

  it('sends the user back to the app when they refuse', async () => {
    const {user} = await member();
    const browser = new Browser(user.id);
    const {path} = await startRequest(browser, await register());
    const {redirectTo} = (await (await browser.post(`${path}/deny`)).json()) as {redirectTo: string};
    const callback = new URL((await browser.fetch(redirectTo)).headers.get('location') ?? '');
    expect(callback.searchParams.get('error')).toBe('access_denied');
  });

  it('emails the user, and stores no usable token', async () => {
    const {user} = await member();
    const tokens = await connect(user.id);

    expect(vi.mocked(sendPlatformEmail)).toHaveBeenCalledWith(
      user.email,
      'An app was connected to your Plunk account',
      expect.anything(),
    );
    const stored = JSON.stringify(await prisma.oauthRecord.findMany());
    expect(stored).not.toContain(tokens.access_token);
    expect(stored).not.toContain(tokens.refresh_token);
  });

  it('refuses a token meant for something else', async () => {
    const {user} = await member();
    const {location} = await startRequest(new Browser(user.id), await register(), {resource: 'https://other.example/mcp'});
    expect(new URL(location).searchParams.get('error')).toBe('invalid_target');
  });
});

describe('using a connection', () => {
  it('goes from an empty account to a project in one conversation', async () => {
    const user = await factories.createUser();
    const {access_token} = await connect(user.id, {...FULL_ACCESS, allProjects: false});

    expect((await call(access_token, 'plunk_list_projects')).text).toContain('No projects yet');
    const created = await call(access_token, 'plunk_create_project', {name: 'Acme'});
    expect(created.isError).toBe(false);

    const project = await prisma.project.findFirstOrThrow({where: {name: 'Acme'}});
    expect((await call(access_token, 'plunk_list_projects')).text).toContain(project.id);
    expect((await call(access_token, 'plunk_list_contacts', {project: project.id})).isError).toBe(false);
    expect((await call(access_token, 'plunk_get_setup_status', {project: project.id})).text).toContain('cannot send yet');
  });

  it('does not show billing details or keys when listing projects', async () => {
    const {user, project} = await member();
    const {access_token} = await connect(user.id);
    const {text} = await call(access_token, 'plunk_list_projects');
    expect(text).toContain(project.id);
    expect(text).not.toMatch(/customer|subscription|billing|pk_/i);
  });

  it('stays within the chosen projects', async () => {
    const {user, project} = await member();
    const other = await factories.createProject();
    await prisma.membership.create({data: {userId: user.id, projectId: other.id, role: 'OWNER'}});
    const {access_token} = await connect(user.id, {
      ...FULL_ACCESS,
      allProjects: false,
      projectIds: [project.id],
      canCreateProjects: false,
    });

    expect((await call(access_token, 'plunk_list_contacts', {project: project.id})).isError).toBe(false);
    expect((await call(access_token, 'plunk_list_contacts', {project: other.id})).text).toContain('did not give this app');
    expect((await call(access_token, 'plunk_list_projects')).text).not.toContain(other.id);
    expect((await call(access_token, 'plunk_create_project', {name: 'Nope'})).isError).toBe(true);
  });

  it('tells the dashboard which projects an app can work in', async () => {
    const {user, project} = await member();
    await connect(user.id, {...FULL_ACCESS, allProjects: false, projectIds: [project.id]});

    const res = await new Browser(user.id).fetch('/users/@me/connections');
    expect(await res.json()).toMatchObject([{allProjects: false, projectIds: [project.id], readOnly: false}]);
  });

  it('never reaches a project the user is not in, even with access to all', async () => {
    const {user} = await member();
    const foreign = await factories.createProject();
    const {access_token} = await connect(user.id);
    expect((await call(access_token, 'plunk_list_contacts', {project: foreign.id})).isError).toBe(true);
  });

  it('adds a domain and returns the records to set', async () => {
    const {user, project} = await member();
    const {access_token} = await connect(user.id);
    vi.spyOn(DomainService, 'addDomain').mockImplementation((projectId, domain) =>
      factories.createDomain({projectId, domain, dkimTokens: ['token1', 'token2', 'token3']}),
    );

    const added = await call(access_token, 'plunk_add_domain', {project: project.id, domain: 'Example.org'});
    expect(added.isError).toBe(false);
    expect(added.text).toContain('token1._domainkey');
    expect(await prisma.domain.count({where: {projectId: project.id, domain: 'example.org'}})).toBe(1);
  });

  it('explains why a domain from another of the user’s projects cannot be added', async () => {
    const {user, project} = await member();
    const {project: owner} = await member();
    await prisma.membership.create({data: {userId: user.id, projectId: owner.id, role: 'OWNER'}});
    await factories.createDomain({projectId: owner.id, domain: 'taken.example'});
    const {access_token} = await connect(user.id);

    const added = await call(access_token, 'plunk_add_domain', {project: project.id, domain: 'taken.example'});
    expect(added.isError).toBe(true);
    expect(added.text).toContain('already linked to project');
  });

  it('cannot change anything when read-only, whatever the API is asked', async () => {
    const {user, project} = await member();
    const {access_token} = await connect(user.id, {...FULL_ACCESS, readOnly: true});

    const {body} = await rpc(access_token, 'tools/list');
    const tools = (body.result?.tools as {name: string; annotations: {readOnlyHint: boolean}}[]) ?? [];
    expect(tools.length).toBeGreaterThan(10);
    expect(tools.every(t => t.annotations.readOnlyHint)).toBe(true);

    // The tools being hidden is not the protection; the API refusing is
    const connection = await prisma.mcpConnection.findFirstOrThrow();
    const headers = {
      'Authorization': `Bearer ${McpConnectionService.issueCredential(connection)}`,
      'X-Project-Id': project.id,
      'Content-Type': 'application/json',
    };
    const contact = await fetch(`${BASE}/contacts`, {method: 'POST', headers, body: '{"email":"a@example.com"}'});
    expect(contact.status).toBe(403);
    const created = await fetch(`${BASE}/users/@me/projects`, {method: 'POST', headers, body: '{"name":"Nope"}'});
    expect(created.status).toBe(403);
  });

  it('cannot reach keys, members or the account', async () => {
    const {user, project} = await member();
    await connect(user.id);
    const connection = await prisma.mcpConnection.findFirstOrThrow();
    const headers = {
      'Authorization': `Bearer ${McpConnectionService.issueCredential(connection)}`,
      'X-Project-Id': project.id,
    };

    for (const path of [`/projects/${project.id}/api-keys`, `/projects/${project.id}/members`, '/users/@me', '/users/@me/connections']) {
      const {status} = await fetch(`${BASE}${path}`, {headers});
      expect([401, 403], path).toContain(status);
    }
  });

  it('does not accept the app’s own token at the API', async () => {
    const {user, project} = await member();
    const {access_token} = await connect(user.id);
    const res = await fetch(`${BASE}/contacts`, {
      headers: {'Authorization': `Bearer ${access_token}`, 'X-Project-Id': project.id},
    });
    expect(res.status).toBe(401);
  });

  it('sends the user to the dashboard for a campaign when the app cannot ask them', async () => {
    const {user, project} = await member();
    const campaign = await factories.createCampaign({projectId: project.id});
    const {access_token} = await connect(user.id);
    const {text} = await call(access_token, 'plunk_send_campaign', {project: project.id, id: campaign.id});

    expect(text).toContain(`${DASHBOARD_URI}/campaigns/${campaign.id}?project=${project.id}`);
    expect((await prisma.campaign.findUniqueOrThrow({where: {id: campaign.id}})).status).toBe('DRAFT');
  });

  it('still takes a secret key', async () => {
    const project = await factories.createProject();
    expect((await call(project.secret, 'plunk_list_contacts')).isError).toBe(false);
  });

  it('slows down an app that calls too often', async () => {
    const {user} = await member();
    const {access_token} = await connect(user.id);
    const {id} = await prisma.mcpConnection.findFirstOrThrow();
    await redis.set(`mcp:requests:${id}`, 1000, 'EX', 60);
    const {res} = await rpc(access_token, 'tools/list');
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
  });
});

describe('ending a connection', () => {
  it('stops working the moment the user disconnects it', async () => {
    const {user} = await member();
    const {access_token, refresh_token, clientId} = await connect(user.id);
    const browser = new Browser(user.id);
    const [app] = (await (await browser.fetch('/users/@me/connections')).json()) as {id: string; name: string}[];
    expect(app?.name).toBe('Test app');

    const {user: stranger} = await member();
    expect((await new Browser(stranger.id).fetch(`/users/@me/connections/${app!.id}`, {method: 'DELETE'})).status).toBe(404);
    expect((await browser.fetch(`/users/@me/connections/${app!.id}`, {method: 'DELETE'})).status).toBe(204);

    expect((await rpc(access_token, 'tools/list')).res.status).toBe(401);
    expect((await token({grant_type: 'refresh_token', refresh_token, client_id: clientId})).status).toBe(400);
  });

  it('allows a refresh to be retried briefly, then treats a spent token as stolen', async () => {
    const {user} = await member();
    const {refresh_token, clientId} = await connect(user.id);
    const refresh = () => token({grant_type: 'refresh_token', refresh_token, client_id: clientId});

    const first = (await (await refresh()).json()) as Tokens;
    expect((await refresh()).status).toBe(200);
    expect((await rpc(first.access_token, 'tools/list')).res.status).toBe(200);

    await prisma.oauthRecord.updateMany({
      where: {model: 'RefreshToken', consumedAt: {not: null}},
      data: {consumedAt: new Date(Date.now() - 60_000)},
    });
    expect((await refresh()).status).toBe(400);
    expect((await rpc(first.access_token, 'tools/list')).res.status).toBe(401);
    await vi.waitFor(async () => {
      expect((await prisma.mcpConnection.findFirstOrThrow()).revokedAt).not.toBeNull();
    });
  });

  it('accepts an authorization code once', async () => {
    const {user} = await member();
    const {exchange} = await connect(user.id);
    expect((await token(exchange)).status).toBe(400);
  });

  it('cleans up expired records, dead connections and unused apps, and nothing else', async () => {
    const {user} = await member();
    const live = await connect(user.id);
    await connect(user.id);
    const unused = await register();
    const dead = await prisma.mcpConnection.findFirstOrThrow({orderBy: {createdAt: 'desc'}});
    const old = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);

    await prisma.mcpConnection.updateMany({data: {createdAt: old}});
    await prisma.oauthRecord.updateMany({where: {model: 'Client'}, data: {createdAt: old}});
    await prisma.oauthRecord.updateMany({where: {grantId: dead.grantId}, data: {expiresAt: old}});

    const result = await cleanUpMcp();
    expect(result.connectionsEnded).toBe(1);
    expect(result.clientsDeleted).toBe(1);
    expect((await rpc(live.access_token, 'tools/list')).res.status).toBe(200);
    expect((await startRequest(new Browser(user.id), unused)).location).toContain('/connect/failed');
  });
});
