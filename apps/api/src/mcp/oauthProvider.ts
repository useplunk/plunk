import {createHmac, generateKeyPairSync} from 'node:crypto';

import Provider, {errors, interactionPolicy} from 'oidc-provider';
import signale from 'signale';

import {DASHBOARD_URI, JWT_SECRET, MCP_URI} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {McpConnectionService} from '../services/McpConnectionService.js';

import {NoSessions, OauthAdapter} from './oauthAdapter.js';

export const OAUTH_PATH = '/mcp/oauth';
/** The one thing a token can be for. What the app may do with it is on the connection. */
export const MCP_SCOPE = 'mcp';
export const MCP_RESOURCE = `${MCP_URI}/mcp`;

const HOUR = 60 * 60;
const DAY = 24 * HOUR;

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Whether a redirect address leads to a program on the user's own computer. */
export function isLocalRedirect(uri: string): boolean {
  const url = URL.parse(uri);
  return !url || !['http:', 'https:'].includes(url.protocol) || LOOPBACK_HOSTS.has(url.hostname);
}

/** Always ask: an app that was approved before can't get a new grant without the user seeing it. */
function consentPolicy() {
  const policy = interactionPolicy.base();
  const {Check} = interactionPolicy;

  for (const name of ['login', 'consent'] as const) {
    policy.get(name)!.checks.clear();
  }

  policy.get('consent')!.checks.add(
    new Check('approval', 'the user has to approve the connection', ctx =>
      ctx.oidc.result?.consent ? Check.NO_NEED_TO_PROMPT : Check.REQUEST_PROMPT,
    ),
  );

  return policy;
}

/** The OAuth server for the hosted MCP endpoint. Not related to signing in to Plunk with Google or GitHub. */
export function createOauthProvider(): Provider {
  const provider = new Provider(MCP_URI, {
    adapter: model => (model === 'Session' ? new NoSessions() : new OauthAdapter(model)),
    // Nothing is signed with it, as all tokens are opaque, but without one the library uses a key from its source code
    jwks: {keys: [generateKeyPairSync('rsa', {modulusLength: 2048}).privateKey.export({format: 'jwk'}) as never]},
    cookies: {keys: [createHmac('sha256', JWT_SECRET).update('mcp-oauth-cookies').digest('hex')]},

    routes: {
      authorization: `${OAUTH_PATH}/authorize`,
      token: `${OAUTH_PATH}/token`,
      registration: `${OAUTH_PATH}/register`,
      revocation: `${OAUTH_PATH}/revoke`,
      jwks: `${OAUTH_PATH}/jwks`,
    },
    scopes: ['offline_access'],
    responseTypes: ['code'],
    pkce: {required: () => true},
    clientAuthMethods: ['none', 'client_secret_basic', 'client_secret_post'],
    // Browser-based apps exchange their code from the page. The endpoint uses no cookies.
    clientBasedCORS: () => true,

    features: {
      devInteractions: {enabled: false},
      userinfo: {enabled: false},
      rpInitiatedLogout: {enabled: false},
      revocation: {enabled: true},
      // On by default, but the MCP endpoint only takes plain bearer tokens and the routes are not served
      dPoP: {enabled: false},
      pushedAuthorizationRequests: {enabled: false},
      // Newer apps identify themselves with the address of a document about them; the rest register
      clientIdMetadataDocument: {enabled: true, ack: 'draft-03'},
      registration: {enabled: true, issueRegistrationAccessToken: false},
      resourceIndicators: {
        enabled: true,
        defaultResource: () => MCP_RESOURCE,
        useGrantedResource: () => true,
        getResourceServerInfo: (_ctx, resource) => {
          if (resource !== MCP_RESOURCE) {
            throw new errors.InvalidTarget();
          }

          return {scope: MCP_SCOPE, audience: MCP_RESOURCE, accessTokenFormat: 'opaque', accessTokenTTL: HOUR};
        },
      },
    },

    extraClientMetadata: {
      properties: ['application_type'],
      validator: (_ctx, _key, _value, metadata) => {
        // Command line apps listen on a random port. Any port is accepted for `native` apps only, and
        // few apps say they are one.
        if (Array.isArray(metadata.redirect_uris) && metadata.redirect_uris.some(uri => isLocalRedirect(String(uri)))) {
          metadata.application_type = 'native';
        }

        // Without it the user would have to sign in again every hour
        if (Array.isArray(metadata.grant_types) && !metadata.grant_types.includes('refresh_token')) {
          metadata.grant_types = [...metadata.grant_types, 'refresh_token'];
        }
      },
    },

    issueRefreshToken: () => true,
    rotateRefreshToken: true,
    expiresWithSession: () => false,
    ttl: {
      AuthorizationCode: 60,
      // Long enough to create an account and verify the email address on the way
      Interaction: HOUR,
      // From the last refresh: an app nobody uses for two months has to ask again
      RefreshToken: 60 * DAY,
      // Ends when the connection is revoked
      Grant: 10 * 365 * DAY,
      Session: HOUR,
    },

    findAccount: async (_ctx, id) => {
      const user = await prisma.user.findUnique({where: {id}, select: {id: true}});
      return user ? {accountId: user.id, claims: () => ({sub: user.id})} : undefined;
    },

    interactions: {
      policy: consentPolicy(),
      url: (_ctx, interaction) => `${OAUTH_PATH}/interaction/${interaction.uid}`,
    },
    // Not a page of our own here: the dashboard explains it in the same style as the consent page
    renderError: ctx => ctx.redirect(`${DASHBOARD_URI}/connect/failed`),
  });

  // Behind nginx and often another proxy. `serveMcp` sets the forwarded address to MCP_URI.
  provider.proxy = true;
  provider.on('server_error', (_ctx, error) => signale.error('[MCP] OAuth server error:', error));
  // The app gave up its access, or a spent refresh token was used again and may have been stolen
  provider.on('grant.revoked', (_ctx, grantId) => {
    McpConnectionService.end(grantId).catch(error => signale.error('[MCP] Failed to end a connection:', error));
  });

  return provider;
}
