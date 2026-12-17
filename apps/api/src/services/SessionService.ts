import {createHash} from 'node:crypto';

import type {Request, Response} from 'express';
import jsonwebtoken from 'jsonwebtoken';
import {getDomain} from 'tldts';

import {API_URI, DASHBOARD_URI, JWT_SECRET, NODE_ENV} from '../app/constants.js';

const SESSION_COOKIE = 'next_token';

/** How long a dashboard sign-in lasts: the token and its cookie expire together. */
const SESSION_LIFETIME_SECONDS = 7 * 24 * 60 * 60;

/** Whether the API is served over HTTPS, which decides whether cookies can be `Secure`. */
export const API_IS_HTTPS = NODE_ENV !== 'development' && API_URI.startsWith('https://');

/**
 * Extract the registrable domain from URL for cookie sharing across subdomains.
 * Uses the Public Suffix List: taking the last two labels would scope the cookie
 * to a public suffix such as ".com.br" or ".co.uk", which browsers reject.
 * e.g., "http://api.example.com" -> ".example.com"
 * e.g., "http://api.example.com.br" -> ".example.com.br"
 * e.g., "http://api.localhost" -> ".localhost"
 * e.g., "http://app.plunk.local" -> ".plunk.local"
 * e.g., "http://localhost" or an IP address -> no domain
 */
function getCookieDomain(): string | undefined {
  if (NODE_ENV === 'development') {
    return undefined;
  }

  try {
    const {hostname} = new URL(API_URI);

    // *.localhost is a reserved TLD, so share the cookie across all of it
    if (hostname.endsWith('.localhost')) {
      return '.localhost';
    }

    // Private suffixes (e.g. up.railway.app) are included, since browsers reject cookies scoped to them too
    const domain = getDomain(hostname, {allowPrivateDomains: true});
    return domain ? `.${domain}` : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Whether the dashboard and API are the same site (same scheme and registrable domain), as browsers define it
 * for SameSite. When they are, the session cookie can be `Lax`, which stops browsers from attaching it to
 * cross-site form submissions. Only split-domain deployments need `None`.
 */
function isDashboardSameSite(): boolean {
  try {
    const api = new URL(API_URI);
    const dashboard = new URL(DASHBOARD_URI);

    if (api.protocol !== dashboard.protocol) {
      return false;
    }

    const apiSite = getDomain(api.hostname, {allowPrivateDomains: true}) ?? api.hostname;
    const dashboardSite = getDomain(dashboard.hostname, {allowPrivateDomains: true}) ?? dashboard.hostname;

    return apiSite === dashboardSite;
  } catch {
    return false;
  }
}

/** The dashboard sign-in: a signed token in an http-only cookie. */
export class SessionService {
  public static readonly COOKIE_NAME = SESSION_COOKIE;

  /** @param expires When the cookie expires; a past date clears it */
  public static cookieOptions(expires: Date = new Date(Date.now() + SESSION_LIFETIME_SECONDS * 1000)) {
    return {
      httpOnly: true,
      expires,
      secure: API_IS_HTTPS,
      sameSite: API_IS_HTTPS && !isDashboardSameSite() ? 'none' : 'lax',
      path: '/',
      domain: getCookieDomain(),
    } as const;
  }

  /** A signed token for this user, valid for one session lifetime. */
  public static sign(userId: string): string {
    return jsonwebtoken.sign({id: userId}, JWT_SECRET, {expiresIn: SESSION_LIFETIME_SECONDS});
  }

  /** Sign the user in on this response. */
  public static start(res: Response, userId: string): Response {
    return res.cookie(SESSION_COOKIE, this.sign(userId), this.cookieOptions());
  }

  /** Sign the browser out on this response. */
  public static end(res: Response): Response {
    return res.cookie(SESSION_COOKIE, '', this.cookieOptions(new Date(0)));
  }

  /** The user the request's session belongs to, or null without a valid one. */
  public static userId(req: Request): string | null {
    const token = this.token(req);

    if (!token) {
      return null;
    }

    try {
      return (jsonwebtoken.verify(token, JWT_SECRET) as {id: string}).id;
    } catch {
      return null;
    }
  }

  /**
   * A stable id for this one session (not the user), for state that must not carry over to the
   * user's other sessions. A hash, so the token itself is never stored.
   */
  public static id(req: Request): string | null {
    const token = this.token(req);
    return token ? createHash('sha256').update(token).digest('hex') : null;
  }

  private static token(req: Request): string | undefined {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    return typeof token === 'string' && token !== '' ? token : undefined;
  }
}
