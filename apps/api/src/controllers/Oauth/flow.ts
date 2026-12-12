import type {AuthMethod} from '@plunk/db';
import type {Request, Response} from 'express';
import signale from 'signale';

import {API_URI, DASHBOARD_URI} from '../../app/constants.js';
import {HttpException} from '../../exceptions/index.js';
import {SessionService} from '../../services/SessionService.js';
import {UserService} from '../../services/UserService.js';

import {issueOAuthState, verifyOAuthState} from './state.js';

const PROVIDER_TIMEOUT_MS = 10_000;

/** What sets one OAuth sign-in provider apart; the flow itself is the same for all of them. */
export interface OAuthProvider {
  name: 'GitHub' | 'Google' | 'Authentik';
  type: Exclude<AuthMethod, 'PASSWORD'>;
  /** The path segment under /oauth, also used in the callback URL */
  path: string;
  enabled: boolean;
  clientId: string;
  clientSecret: string;
  authorizeUrl: string;
  /** Sent to the authorize URL besides client_id, redirect_uri, response_type and state */
  authorizeParams: Record<string, string>;
  tokenUrl: string;
  /**
   * The account's email address, and whether the provider says it belongs to the person signing
   * in. An unconfirmed address could be anyone's, so it never signs in or creates an account.
   */
  fetchEmail(accessToken: string): Promise<{email?: unknown; verified: boolean} | null>;
}

/**
 * GET a provider API as JSON with the access token. Null when the provider does not answer in time
 * or answers with an error, so a provider outage fails the sign-in instead of hanging it.
 */
export async function providerJson<T>(url: string, accessToken: string): Promise<T | null> {
  return fetchJson<T>(url, {headers: {Authorization: `Bearer ${accessToken}`}});
}

async function fetchJson<T>(url: string, init: RequestInit): Promise<T | null> {
  try {
    const response = await fetch(url, {...init, signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS)});
    return response.ok ? ((await response.json()) as T) : null;
  } catch (error) {
    signale.warn(`[OAUTH] Request to ${new URL(url).host} failed:`, error);
    return null;
  }
}

function callbackUrl(provider: OAuthProvider): string {
  return `${API_URI}/oauth/${provider.path}/callback`;
}

function backToLogin(res: Response, message: string) {
  return res.redirect(`${DASHBOARD_URI}/auth/login?${new URLSearchParams({message}).toString()}`);
}

/** Send the browser to the provider's consent screen. */
export function startOAuth(provider: OAuthProvider, res: Response) {
  if (!provider.enabled) {
    throw new HttpException(404, `${provider.name} OAuth is not configured`);
  }

  const query = new URLSearchParams({
    ...provider.authorizeParams,
    client_id: provider.clientId,
    redirect_uri: callbackUrl(provider),
    response_type: 'code',
    state: issueOAuthState(res),
  });

  return res.redirect(`${provider.authorizeUrl}?${query.toString()}`);
}

/**
 * The provider sent the browser back: exchange the code, find or create the account for the
 * confirmed email and start a session. Every failure goes back to the login page with a message.
 */
export async function finishOAuth(provider: OAuthProvider, req: Request, res: Response) {
  if (!provider.enabled) {
    throw new HttpException(404, `${provider.name} OAuth is not configured`);
  }

  if (!verifyOAuthState(req, res)) {
    return backToLogin(res, 'Invalid OAuth state, please try again');
  }

  const {code} = req.query;

  if (!code || typeof code !== 'string') {
    return backToLogin(res, 'Invalid OAuth callback');
  }

  const token = await fetchJson<{access_token?: unknown}>(provider.tokenUrl, {
    method: 'POST',
    headers: {'Content-type': 'application/x-www-form-urlencoded', 'Accept': 'application/json'},
    body: new URLSearchParams({
      client_id: provider.clientId,
      client_secret: provider.clientSecret,
      code,
      redirect_uri: callbackUrl(provider),
      grant_type: 'authorization_code',
    }),
  });

  if (typeof token?.access_token !== 'string') {
    return backToLogin(res, `Failed to authenticate with ${provider.name}`);
  }

  const identity = await provider.fetchEmail(token.access_token);

  if (!identity || typeof identity.email !== 'string' || identity.email === '') {
    return backToLogin(res, `Failed to retrieve email from ${provider.name}`);
  }

  if (!identity.verified) {
    return backToLogin(res, `Verify your email address with ${provider.name} first, then try again`);
  }

  let user = await UserService.email(identity.email);

  if (!user) {
    try {
      user = await UserService.create({email: identity.email, type: provider.type});
    } catch (error) {
      if (error instanceof HttpException) {
        return backToLogin(res, error.message);
      }
      throw error;
    }
  }

  if (user.type !== provider.type) {
    return backToLogin(res, 'You used another form of authentication');
  }

  return SessionService.start(res, user.id).redirect(DASHBOARD_URI);
}
