import {Controller, Get, Middleware, Post} from '@overnightjs/core';
import {UserSchemas} from '@plunk/shared';
import type {MfaRecoveryCodes} from '@plunk/types';
import type {NextFunction, Request, Response} from 'express';

import {TWO_FACTOR_ENABLED} from '../app/constants.js';
import {BadRequest, NotAuthenticated} from '../exceptions/index.js';
import {isAuthenticated, requireEmailVerified} from '../middleware/auth.js';
import {sessionUserId} from '../middleware/authContext.js';
import {MfaService} from '../services/MfaService.js';
import {UserService} from '../services/UserService.js';
import {CatchAsync} from '../utils/asyncHandler.js';

/**
 * The signed-in user with their password hash. Two-factor authentication only covers password
 * logins: Google and GitHub accounts rely on the provider's own second factor.
 */
async function passwordUser(userId: string) {
  const user = await UserService.withPassword({id: userId});

  if (user === undefined) {
    throw new NotAuthenticated();
  }

  if (user === null) {
    throw new BadRequest(
      'Two-factor authentication is for accounts that sign in with a password. Turn it on with your Google or GitHub account instead.',
    );
  }

  return user;
}

@Controller('users/@me/mfa')
export class Mfa {
  @Get('')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async status(req: Request, res: Response, _next: NextFunction) {
    return res.json(await MfaService.status(sessionUserId(res)));
  }

  /**
   * Start adding an authenticator app: returns the secret to scan. Nothing changes at login yet.
   * Asks for the password, so a stolen session can't put the attacker's phone on the account and
   * lock the owner out. Confirming the code needs no password again: only this step creates the
   * pending factor it confirms.
   */
  @Post('totp')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async startTotp(req: Request, res: Response, _next: NextFunction) {
    if (!TWO_FACTOR_ENABLED) {
      throw new BadRequest('Two-factor authentication is not available on this Plunk instance');
    }

    const {password} = UserSchemas.mfaTotpStart.parse(req.body);
    const user = await passwordUser(sessionUserId(res));

    // Counts towards the same limit as codes, so this can't be used to guess the password either.
    // The correct code at the next step clears the count.
    await MfaService.reserveAttempt(user.id);

    if (!(await UserService.verifyPassword(user, password))) {
      throw new BadRequest('That password is incorrect');
    }

    return res.json(await MfaService.startTotpSetup(user.id, user.email));
  }

  /** Confirm the app with its first code. This turns 2FA on and returns the recovery codes, once. */
  @Post('totp/verify')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async verifyTotp(req: Request, res: Response, _next: NextFunction) {
    if (!TWO_FACTOR_ENABLED) {
      throw new BadRequest('Two-factor authentication is not available on this Plunk instance');
    }

    const {code} = UserSchemas.mfaTotpVerify.parse(req.body);
    const user = await passwordUser(sessionUserId(res));

    const recoveryCodes = await MfaService.confirmTotpSetup(user.id, code);

    MfaService.notify(user, 'enabled');

    const response: MfaRecoveryCodes = {recoveryCodes};
    return res.json(response);
  }

  @Post('recovery-codes')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async regenerateRecoveryCodes(req: Request, res: Response, _next: NextFunction) {
    const {password, code} = UserSchemas.mfaConfirm.parse(req.body);
    const user = await passwordUser(sessionUserId(res));
    await MfaService.confirmIdentity(user, password, code);

    const recoveryCodes = await MfaService.regenerateRecoveryCodes(user.id);

    MfaService.notify(user, 'recovery-codes-regenerated');

    const response: MfaRecoveryCodes = {recoveryCodes};
    return res.json(response);
  }

  /** Turn 2FA off. Allowed even when TWO_FACTOR_ENABLED is off, so nobody is stuck with it. */
  @Post('disable')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async disable(req: Request, res: Response, _next: NextFunction) {
    const {password, code} = UserSchemas.mfaConfirm.parse(req.body);
    const user = await passwordUser(sessionUserId(res));
    await MfaService.confirmIdentity(user, password, code);

    await MfaService.disable(user.id);

    MfaService.notify(user, 'disabled');

    return res.json({success: true});
  }
}
