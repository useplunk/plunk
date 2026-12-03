import {Controller, Get, Middleware, Post} from '@overnightjs/core';
import {sendPlatformEmail, TwoFactorChangedEmail} from '@plunk/email';
import {UserSchemas} from '@plunk/shared';
import type {MfaRecoveryCodes} from '@plunk/types';
import type {NextFunction, Request, Response} from 'express';
import * as React from 'react';

import {DASHBOARD_URI, LANDING_URI, TWO_FACTOR_ENABLED} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {BadRequest, NotAuthenticated} from '../exceptions/index.js';
import {isAuthenticated, requireEmailVerified} from '../middleware/auth.js';
import {AuthService} from '../services/AuthService.js';
import {MfaService} from '../services/MfaService.js';
import {CatchAsync} from '../utils/asyncHandler.js';

type TwoFactorEvent = React.ComponentProps<typeof TwoFactorChangedEmail>['event'];

/**
 * The signed-in user, read from the database rather than UserService's Redis cache, because the
 * password hash is checked against it. Two-factor authentication only covers password logins:
 * Google and GitHub accounts rely on the provider's own second factor.
 */
async function passwordUser(userId: string) {
  const user = await prisma.user.findUnique({where: {id: userId}});

  if (!user) {
    throw new NotAuthenticated();
  }

  if (user.type !== 'PASSWORD' || !user.password) {
    throw new BadRequest(
      'Two-factor authentication is for accounts that sign in with a password. Turn it on with your Google or GitHub account instead.',
    );
  }

  return {...user, password: user.password};
}

/**
 * Re-authentication for actions that weaken or reset 2FA: a stolen session alone must not be
 * enough. The password is checked before the code, so a wrong password never uses up a recovery code.
 */
async function confirmIdentity(userId: string, password: string, code: string) {
  const user = await passwordUser(userId);

  if (!(await MfaService.isEnabled(user.id))) {
    throw new BadRequest('Two-factor authentication is not turned on');
  }

  // One attempt covers the password and the code together, counted before either is checked.
  await MfaService.reserveAttempt(user.id);

  if (!(await AuthService.verifyHash(password, user.password))) {
    throw new BadRequest('That password is incorrect');
  }

  const result = await MfaService.verifySecondFactor(user.id, code, {attemptReserved: true});

  if (!result.ok) {
    throw new BadRequest('That code didn’t work. Try the newest one.');
  }

  return user;
}

function notify(email: string, event: TwoFactorEvent, subject: string) {
  void sendPlatformEmail(
    email,
    subject,
    React.createElement(TwoFactorChangedEmail, {
      event,
      accountUrl: `${DASHBOARD_URI}/account`,
      landingUrl: LANDING_URI,
    }),
  );
}

@Controller('users/@me/mfa')
export class Mfa {
  @Get('')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async status(req: Request, res: Response, _next: NextFunction) {
    return res.json(await MfaService.status(res.locals.auth.userId));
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
    const user = await passwordUser(res.locals.auth.userId);

    // Counts towards the same limit as codes, so this can't be used to guess the password either.
    // The correct code at the next step clears the count.
    await MfaService.reserveAttempt(user.id);

    if (!(await AuthService.verifyHash(password, user.password))) {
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
    const user = await passwordUser(res.locals.auth.userId);

    const recoveryCodes = await MfaService.confirmTotpSetup(user.id, code);

    notify(user.email, 'enabled', 'Two-factor authentication is on');

    const response: MfaRecoveryCodes = {recoveryCodes};
    return res.json(response);
  }

  @Post('recovery-codes')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async regenerateRecoveryCodes(req: Request, res: Response, _next: NextFunction) {
    const {password, code} = UserSchemas.mfaConfirm.parse(req.body);
    const user = await confirmIdentity(res.locals.auth.userId, password, code);

    const recoveryCodes = await MfaService.regenerateRecoveryCodes(user.id);

    notify(user.email, 'recovery-codes-regenerated', 'New recovery codes were created');

    const response: MfaRecoveryCodes = {recoveryCodes};
    return res.json(response);
  }

  /** Turn 2FA off. Allowed even when TWO_FACTOR_ENABLED is off, so nobody is stuck with it. */
  @Post('disable')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async disable(req: Request, res: Response, _next: NextFunction) {
    const {password, code} = UserSchemas.mfaConfirm.parse(req.body);
    const user = await confirmIdentity(res.locals.auth.userId, password, code);

    await MfaService.disable(user.id);

    notify(user.email, 'disabled', 'Two-factor authentication is off');

    return res.json({success: true});
  }
}
