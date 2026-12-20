/** Tests for a signed-in user's account, as the hosted server connects it, instead of a project key. */

import {afterEach, describe, expect, it, vi} from 'vitest';

import {createPlunkHttpHandler, type HttpServerOptions} from '../http.js';

const API = 'https://api.example.com';
const ACCOUNT = {token: 'credential', projects: [{id: 'p-1', name: 'Acme'}], canCreateProjects: true};

afterEach(() => {
  vi.restoreAllMocks();
});

function handler(options: Partial<HttpServerOptions> = {}) {
  return createPlunkHttpHandler({
    apiUrl: API,
    readOnly: false,
    authenticate: (token) => Promise.resolve(token === 'good' ? {account: ACCOUNT, readOnly: false} : null),
    resourceMetadataUrl: 'https://mcp.example.com/.well-known/oauth-protected-resource/mcp',
    dashboardUrl: 'https://app.example.com',
    ...options,
  });
}

function mockApi(body: unknown) {
  const seen: {url: string; method: string; headers: Headers; body: unknown}[] = [];

  vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
    seen.push({
      url: String(url),
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    return Promise.resolve(Response.json(body));
  });

  return seen;
}

async function rpc(
  method: string,
  params: Record<string, unknown> = {},
  {token = 'good' as string | null, options = {} as Partial<HttpServerOptions>, headers = {}} = {},
) {
  const response = await handler(options).fetch(
    new Request('http://mcp.example.com/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(token ? {Authorization: `Bearer ${token}`} : {}),
        ...headers,
      },
      body: JSON.stringify({jsonrpc: '2.0', id: 1, method, params}),
    }),
  );
  const text = await response.clone().text();
  const data = text.startsWith('{') ? text : (/^data: (.*)$/m.exec(text)?.[1] ?? '{}');
  return {response, text, result: (JSON.parse(data) as {result?: Record<string, unknown>}).result ?? {}};
}

async function toolNames(options: Partial<HttpServerOptions> = {}) {
  const {result} = await rpc('tools/list', {}, {options});
  return (result.tools as {name: string}[]).map((t) => t.name);
}

const withAccess = (access: {readOnly?: boolean; canCreateProjects?: boolean}): Partial<HttpServerOptions> => ({
  authenticate: () =>
    Promise.resolve({
      account: {...ACCOUNT, canCreateProjects: access.canCreateProjects ?? true},
      readOnly: access.readOnly ?? false,
    }),
});

describe('signing in', () => {
  it('points an app without a valid token to the sign-in', async () => {
    const missing = await rpc('tools/list', {}, {token: null});
    expect(missing.response.status).toBe(401);
    expect(missing.response.headers.get('www-authenticate')).toBe(
      'Bearer resource_metadata="https://mcp.example.com/.well-known/oauth-protected-resource/mcp"',
    );

    const expired = await rpc('tools/list', {}, {token: 'old'});
    expect(expired.response.status).toBe(401);
    expect(expired.response.headers.get('www-authenticate')).toContain('error="invalid_token"');
  });

  it('passes on a refusal that is not about the token', async () => {
    const {response} = await rpc(
      'tools/list',
      {},
      {options: {authenticate: () => Promise.resolve(new Response(null, {status: 429}))}},
    );
    expect(response.status).toBe(429);
  });
});

describe('account tools', () => {
  it('come on top of the project tools, which take any project ID', async () => {
    const {result} = await rpc('tools/list');
    const tools = result.tools as {
      name: string;
      title?: string;
      annotations?: {readOnlyHint?: boolean};
      inputSchema: {properties?: Record<string, {enum?: string[]}>; required?: string[]};
    }[];
    expect(tools).toHaveLength(49);

    for (const tool of tools) {
      // Both are required for the Claude connector directory
      expect(tool.title, tool.name).toBeTruthy();
      expect(tool.annotations?.readOnlyHint, tool.name).toBeTypeOf('boolean');

      const isAccountTool = ['plunk_list_projects', 'plunk_create_project'].includes(tool.name);
      expect(tool.inputSchema.required?.includes('project') ?? false, tool.name).toBe(!isAccountTool);
      expect(tool.inputSchema.properties?.project?.enum, tool.name).toBeUndefined();
    }
  });

  it('follow what the user allowed', async () => {
    expect(await toolNames(withAccess({canCreateProjects: false}))).not.toContain('plunk_create_project');

    const readOnly = await toolNames(withAccess({readOnly: true}));
    expect(readOnly).toContain('plunk_list_projects');
    expect(readOnly).not.toContain('plunk_create_project');
    expect(readOnly).not.toContain('plunk_add_domain');
  });

  it('name the project in a header, and send the caller’s address along', async () => {
    const seen = mockApi({id: 'd-1', domain: 'example.com', dnsRecords: [{type: 'CNAME'}]});
    const {text} = await rpc(
      'tools/call',
      {name: 'plunk_add_domain', arguments: {project: 'p-new', domain: 'example.com'}},
      {options: {forwardClientIp: true}, headers: {'X-Forwarded-For': '203.0.113.7'}},
    );

    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({url: `${API}/domains`, method: 'POST', body: {projectId: 'p-new', domain: 'example.com'}});
    expect(seen[0]?.headers.get('x-project-id')).toBe('p-new');
    expect(seen[0]?.headers.get('authorization')).toBe('Bearer credential');
    expect(seen[0]?.headers.get('x-forwarded-for')).toBe('203.0.113.7');
    expect(text).toContain('dnsRecords');
  });
});

describe('confirmation for an app that cannot ask', () => {
  it('links to the page where the user can send it', async () => {
    const seen = mockApi({success: true, data: {id: 'c-1', name: 'News', totalRecipients: 12}});
    const {text} = await rpc('tools/call', {name: 'plunk_send_campaign', arguments: {project: 'p-1', id: 'c-1'}});

    expect(text).toContain('https://app.example.com/campaigns/c-1?project=p-1');
    expect(seen.filter((call) => call.method !== 'GET')).toEqual([]);
  });

  it('suggests a campaign for an email to several people', async () => {
    const seen = mockApi({});
    const {text} = await rpc('tools/call', {
      name: 'plunk_send_email',
      arguments: {project: 'p-1', to: ['a@example.com', 'b@example.com'], subject: 'Hi', body: 'Hi'},
    });

    expect(text).toContain('create a campaign');
    expect(seen).toEqual([]);
  });
});
