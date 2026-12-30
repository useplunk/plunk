import type {NextFunction, Request, Response} from 'express';
import {hasApiKeyPermission} from '@plunk/shared';
import type {ApiKeyLevel, ApiKeyPermissions, ApiKeyResource} from '@plunk/shared';

import {ErrorCode, HttpException} from '../exceptions/index.js';

type Grant = readonly [ApiKeyResource, ApiKeyLevel];

function keyHas(auth: Response['locals']['auth'], [resource, level]: Grant): boolean {
  // A key without a grant (the public key) never reaches these routes; refuse rather than assume.
  return (
    auth?.permissions !== undefined &&
    hasApiKeyPermission(
      {fullAccess: auth.permissions.fullAccess, permissions: auth.permissions.permissions as ApiKeyPermissions},
      resource,
      level,
    )
  );
}

function denied(type: string | undefined, grants: readonly Grant[]): HttpException {
  const needed = grants.map(([resource, level]) => `${resource}: ${level}`).join(' or ');
  const [resource, level] = grants[0]!;
  const who = type === 'oauth' ? 'This connection is read-only. Reconnect with full access: it' : 'This API key';
  return new HttpException(403, `${who} needs ${needed}.`, ErrorCode.API_KEY_PERMISSION_DENIED, {
    resource,
    level,
  });
}

/**
 * For a check that depends on the request body rather than the route, such as `subscribed` on a
 * send. Dashboard sessions pass; a key or AI app connection without the grant throws the same 403 as requirePermission.
 */
export function assertApiKeyPermission(res: Response, resource: ApiKeyResource, level: ApiKeyLevel): void {
  const auth = res.locals.auth;
  if (auth?.type !== 'jwt' && !keyHas(auth, [resource, level])) {
    throw denied(auth?.type, [[resource, level]]);
  }
}

/**
 * Refuses a secret key or AI app connection that has none of the given grants. Dashboard sessions pass straight through:
 * their access is decided by membership. Goes right after requireAuth / requireSecretKey and before
 * rate limits and idempotency, so a refused key spends neither.
 */
export function requireAnyPermission(...grants: readonly Grant[]) {
  return function requirePermission(_req: Request, res: Response, next: NextFunction) {
    const auth = res.locals.auth;

    if (auth?.type === 'jwt' || grants.some(grant => keyHas(auth, grant))) {
      return next();
    }

    next(denied(auth?.type, grants));
  };
}

/** Refuses a secret key that lacks `resource: level`. */
export function requirePermission(resource: ApiKeyResource, level: ApiKeyLevel) {
  return requireAnyPermission([resource, level]);
}

/**
 * Marks a route any secret key may call because it reads and changes no project data. Exists so
 * the route audit sees a decision rather than a forgotten guard.
 */
export function anySecretKey(_req: Request, _res: Response, next: NextFunction) {
  next();
}

/**
 * Routes no API key or AI app may call, whatever its permissions: team members, key management,
 * step-up. A stolen key must not be able to add people or mint more keys.
 */
export function dashboardOnly(_req: Request, res: Response, next: NextFunction) {
  if (res.locals.auth?.type !== 'jwt') {
    return next(
      new HttpException(
        403,
        'This endpoint is only available from the Plunk dashboard. API keys and connected apps cannot call it.',
        ErrorCode.DASHBOARD_ONLY,
      ),
    );
  }

  next();
}
