import type {Response} from 'express';

import {NotAuthenticated} from '../exceptions/index.js';

/**
 * Authentication response data attached to Express Response.locals
 * Contains authentication context for the current request
 */
export interface AuthResponse {
  /** Authentication method used (JWT cookie or API key) */
  type: 'jwt' | 'apiKey';

  /** User ID (only present for JWT authentication) */
  userId?: string;

  /** Missing behind isAuthenticated: those routes are about the account, or name their project in the URL. */
  projectId: string;

  /** The secret key that authenticated the request. Absent for dashboard sessions and the public key. */
  apiKeyId?: string;

  /** What that secret key may do. Absent for dashboard sessions and the public key. */
  permissions?: ApiKeyGrant;

  /** Verified sending domains the key is limited to; null when it may send from any. */
  domainRestriction?: ApiKeyDomainRestriction | null;
}

export interface ApiKeyGrant {
  fullAccess: boolean;
  /** resource -> level; see API_KEY_RESOURCES in @plunk/shared */
  permissions: Partial<Record<string, 'read' | 'write'>>;
}

export interface ApiKeyDomainRestriction {
  domainIds: string[];
}

/** The signed-in user's id, on a route only a dashboard session can reach. */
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
