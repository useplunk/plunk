import {createPlunkHttpHandler, type PlunkHttpHandler, toNodeListener} from '@plunk/mcp/http';
import type {NextFunction, Request, RequestHandler, Response as ExpressResponse} from 'express';
import type Provider from 'oidc-provider';
import signale from 'signale';

import {DASHBOARD_URI, MCP_ENABLED, MCP_URI, PORT} from '../app/constants.js';
import {Keys} from '../services/keys.js';
import {McpConnectionService} from '../services/McpConnectionService.js';
import {countAttempt} from '../utils/attempts.js';

import {createOauthProvider, MCP_RESOURCE, MCP_SCOPE, OAUTH_PATH} from './oauthProvider.js';

const RESOURCE_METADATA_PATH = '/.well-known/oauth-protected-resource';
const AUTHORIZATION_SERVER_PATHS = ['/.well-known/oauth-authorization-server', '/.well-known/openid-configuration'];

const REQUESTS_PER_MINUTE = 120;
// Per address, and web apps register all their users from a few addresses
const REGISTRATIONS_PER_HOUR = 200;

let provider: Provider | undefined;

/** The OAuth server, created on first use. Only call it when MCP_ENABLED. */
export function oauthProvider(): Provider {
  provider ??= createOauthProvider();
  return provider;
}

function tooManyRequests(retryAfter: number): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      error: {code: -32029, message: `Too many requests. Try again in ${retryAfter} seconds.`},
      id: null,
    }),
    {status: 429, headers: {'Content-Type': 'application/json', 'Retry-After': String(retryAfter)}},
  );
}

function createMcpEndpoint(): PlunkHttpHandler {
  return createPlunkHttpHandler({
    // The tools call the API like any client would, so its checks and request log apply to them
    apiUrl: `http://127.0.0.1:${PORT}`,
    readOnly: false,
    allowedOrigins: '*',
    dashboardUrl: DASHBOARD_URI,
    resourceMetadataUrl: `${MCP_URI}${RESOURCE_METADATA_PATH}/mcp`,
    forwardClientIp: true,
    authenticate: async token => {
      const accessToken = await oauthProvider().AccessToken.find(token);

      if (!accessToken?.grantId || accessToken.aud !== MCP_RESOURCE) {
        return null;
      }

      const connection = await McpConnectionService.findActiveByGrant(accessToken.grantId);

      if (!connection) {
        return null;
      }

      const {allowed, retryAfter} = await countAttempt(Keys.Mcp.requests(connection.id), REQUESTS_PER_MINUTE, 60);

      if (!allowed) {
        return tooManyRequests(retryAfter);
      }

      void McpConnectionService.recordUse(connection.id);

      return {
        readOnly: connection.readOnly,
        account: {
          // Never the app's own token: the API would otherwise accept it directly
          token: McpConnectionService.issueCredential(connection),
          projects: await McpConnectionService.projects(connection),
          canCreateProjects: connection.canCreateProjects && !connection.readOnly,
        },
      };
    },
    onerror: error => signale.error('[MCP]', error),
  });
}

/**
 * Serves the MCP endpoint and its OAuth server on MCP_URI. Has to come before anything that reads the
 * request body, since both read it themselves. The consent endpoints (`/mcp/oauth/interaction`) are
 * ordinary API routes, see controllers/McpConsent.ts.
 */
export function serveMcp(): RequestHandler {
  if (!MCP_ENABLED) {
    return (_req, _res, next) => next();
  }

  const {host, hostname, protocol} = new URL(MCP_URI);
  const handleMcp = toNodeListener(createMcpEndpoint(), error => signale.error('[MCP]', error));
  const handleOauth = oauthProvider().callback();

  return (req: Request, res: ExpressResponse, next: NextFunction) => {
    if (req.hostname !== hostname) {
      return next();
    }

    if (req.path === '/mcp') {
      // Express has worked out the caller's address from the proxies it trusts
      req.headers['x-forwarded-for'] = req.ip ?? '';
      return handleMcp(req, res);
    }

    if (req.path === RESOURCE_METADATA_PATH || req.path === `${RESOURCE_METADATA_PATH}/mcp`) {
      res.set('Access-Control-Allow-Origin', '*');
      return res.json({
        resource: MCP_RESOURCE,
        resource_name: 'Plunk',
        authorization_servers: [MCP_URI],
        scopes_supported: [MCP_SCOPE],
        bearer_methods_supported: ['header'],
      });
    }

    const isOauth = req.path.startsWith(`${OAUTH_PATH}/`) && !req.path.startsWith(`${OAUTH_PATH}/interaction/`);

    if (!isOauth && !AUTHORIZATION_SERVER_PATHS.includes(req.path)) {
      return next();
    }

    // The library builds addresses and cookies from these, and TLS ends at a proxy before ours
    req.headers['x-forwarded-proto'] = protocol.slice(0, -1);
    req.headers['x-forwarded-host'] = host;

    if (req.path === `${OAUTH_PATH}/authorize`) {
      requestMcpScope(req);
    }

    if (req.path !== `${OAUTH_PATH}/register`) {
      return void handleOauth(req, res);
    }

    countAttempt(Keys.Mcp.registrations(req.ip ?? ''), REGISTRATIONS_PER_HOUR, 60 * 60).then(
      ({allowed, retryAfter}) =>
        allowed
          ? void handleOauth(req, res)
          : res.status(429).set('Retry-After', String(retryAfter)).json({error: 'temporarily_unavailable'}),
      next,
    );
  };
}

/** Scopes are optional in OAuth and some apps send none, which would leave nothing to approve. */
function requestMcpScope(req: Request): void {
  const url = new URL(req.url, MCP_URI);
  const scopes = new Set((url.searchParams.get('scope') ?? '').split(' ').filter(Boolean)).add(MCP_SCOPE);

  url.searchParams.set('scope', [...scopes].join(' '));
  req.url = `${url.pathname}${url.search}`;
  req.originalUrl = req.url;
}
