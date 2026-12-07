import type {NextFunction, Request, Response} from 'express';
import {hasApiKeyPermission} from '@plunk/shared';
import type {ApiKeyLevel, ApiKeyPermissions, ApiKeyResource} from '@plunk/shared';

import {ErrorCode, HttpException} from '../exceptions/index.js';

/**
 * Refuses a secret key that lacks `resource: level`. Dashboard sessions pass straight through: their
 * access is decided by membership. Goes right after requireAuth / requireSecretKey and before rate
 * limits and idempotency, so a refused key spends neither.
 */
export function requirePermission(resource: ApiKeyResource, level: ApiKeyLevel) {
  return function requirePermission(_req: Request, res: Response, next: NextFunction) {
    const auth = res.locals.auth;

    if (auth?.type !== 'apiKey') {
      return next();
    }

    // A key without a grant (the public key) never reaches these routes; refuse rather than assume.
    const allowed =
      auth.permissions !== undefined &&
      hasApiKeyPermission(
        {fullAccess: auth.permissions.fullAccess, permissions: auth.permissions.permissions as ApiKeyPermissions},
        resource,
        level,
      );

    if (!allowed) {
      return next(
        new HttpException(403, `This API key needs ${resource}: ${level}.`, ErrorCode.API_KEY_PERMISSION_DENIED, {
          resource,
          level,
        }),
      );
    }

    next();
  };
}

/**
 * Routes no API key may call, whatever its permissions: team members, key management, step-up.
 * A stolen key must not be able to add people or mint more keys.
 */
export function dashboardOnly(_req: Request, res: Response, next: NextFunction) {
  if (res.locals.auth?.type === 'apiKey') {
    return next(
      new HttpException(
        403,
        'This endpoint is only available from the Plunk dashboard. API keys cannot call it.',
        ErrorCode.DASHBOARD_ONLY,
      ),
    );
  }

  next();
}
