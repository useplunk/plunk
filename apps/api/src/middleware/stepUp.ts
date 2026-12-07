import {createHash} from 'node:crypto';

import type {Request} from 'express';

import {redis} from '../database/redis.js';
import {ErrorCode, HttpException, NotAuthenticated} from '../exceptions/index.js';
import {Keys} from '../services/keys.js';
import {MfaService} from '../services/MfaService.js';

/**
 * A recent second-factor answer, for actions that hand out access: creating, rolling and revoking
 * API keys, widening one, and adding or promoting team members. Without it a stolen session could
 * add a no-2FA account as admin and mint keys from there.
 *
 * The window means an incident (revoking several keys) doesn't need a fresh TOTP code per action;
 * a code can't be reused within its 30 seconds anyway. It is tied to the session token, so another
 * session doesn't inherit it.
 */
export const STEP_UP_WINDOW_SECONDS = 5 * 60;

function sessionKey(req: Request): string {
  const token: string | undefined = req.cookies?.next_token;
  if (!token) {
    throw new NotAuthenticated();
  }
  return Keys.ApiKey.stepUp(createHash('sha256').update(token).digest('hex'));
}

/**
 * Passes for users without 2FA (there is nothing to ask for). Otherwise throws 403
 * STEP_UP_REQUIRED unless this session answered a code in the last five minutes; the dashboard then
 * asks for one and retries. Call it after the admin check, so members are not asked for a code
 * for something they can't do anyway.
 */
export async function requireRecentStepUp(req: Request, userId: string): Promise<void> {
  if (!(await MfaService.isEnabled(userId))) {
    return;
  }

  if ((await redis.exists(sessionKey(req))) === 1) {
    return;
  }

  throw new HttpException(
    403,
    'Enter a code from your authenticator app to continue.',
    ErrorCode.STEP_UP_REQUIRED,
  );
}

/** Opens the window for this session after a correct code. */
export async function recordStepUp(req: Request): Promise<Date> {
  await redis.set(sessionKey(req), '1', 'EX', STEP_UP_WINDOW_SECONDS);
  return new Date(Date.now() + STEP_UP_WINDOW_SECONDS * 1000);
}
