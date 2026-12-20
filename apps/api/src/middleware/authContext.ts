import type {Response} from 'express';

import {NotAuthenticated} from '../exceptions/index.js';

/**
 * Authentication response data attached to Express Response.locals
 * Contains authentication context for the current request
 */
export interface AuthResponse {
  /** Dashboard session, project key, or an AI app a user signed in from (see McpConnectionService) */
  type: 'jwt' | 'apiKey' | 'oauth';

  /** The user, for a dashboard session and an AI app connection */
  userId?: string;

  /** Missing behind isAuthenticated: those routes are about the account, or name their project in the URL. */
  projectId: string;

  /** The secret key that authenticated the request. Absent for dashboard sessions and the public key. */
  apiKeyId?: string;

  /** The AI app connection that authenticated the request (`oauth` only). */
  connection?: McpConnectionAccess;

  /** What the secret key or connection may do. Absent for dashboard sessions and the public key. */
  permissions?: ApiKeyGrant;

  /** Verified sending domains the key is limited to; null when it may send from any. */
  domainRestriction?: ApiKeyDomainRestriction | null;
}

export interface McpConnectionAccess {
  id: string;
  readOnly: boolean;
  canCreateProjects: boolean;
  /** null: every project the user is in */
  projectIds: string[] | null;
}

export interface ApiKeyGrant {
  fullAccess: boolean;
  /** resource -> level; see API_KEY_RESOURCES in @plunk/shared */
  permissions: Partial<Record<string, 'read' | 'write'>>;
}

export interface ApiKeyDomainRestriction {
  domainIds: string[];
}

/** The user's id, for a dashboard session or an AI app connection. Throws for API keys, which have no user. */
export function sessionUserId(res: Response): string {
  const {userId} = res.locals.auth;
  if (!userId) {
    throw new NotAuthenticated();
  }
  return userId;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express only takes its types this way
  namespace Express {
    interface Locals {
      /** Set by the auth middleware (requireAuth, requireSecretKey, requirePublicKey). */
      auth: AuthResponse;

      /** Set by the requestId middleware on every request; echoed in error responses and logs */
      requestId?: string;
    }
  }
}
