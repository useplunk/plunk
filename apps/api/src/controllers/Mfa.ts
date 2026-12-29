import {UserSchemas, UtilitySchemas} from '@plunk/shared';
import type {MfaFactorAdded, MfaRecoveryCodes} from '@plunk/types';
import type {NextFunction, Request, Response} from 'express';

import {TWO_FACTOR_ENABLED} from '../app/constants.js';
import {BadRequest, NotAuthenticated} from '../exceptions/index.js';
import {isAuthenticated, requireEmailVerified} from '../middleware/auth.js';
import {sessionUserId} from '../middleware/authContext.js';
import {MfaService} from '../services/MfaService.js';
import {PasskeyService} from '../services/PasskeyService.js';
import {UserService} from '../services/UserService.js';
import {CatchAsync} from '../utils/asyncHandler.js';
import {Controller, Get, Middleware, Patch, Post} from '../utils/routing.js';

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

function requireAvailable() {
  if (!TWO_FACTOR_ENABLED) {
    throw new BadRequest('Two-factor authentication is not available on this Plunk instance');
  }
}

/** Tell the user about a new factor, and answer with the recovery codes if it was the first. */
function factorAdded(
  res: Response,
  user: {id: string; email: string},
  recoveryCodes: string[] | null,
  addedEvent: 'totp-added' | 'passkey-added',
) {
  MfaService.notify(user, recoveryCodes ? 'enabled' : addedEvent);

  const response: MfaFactorAdded = {recoveryCodes};
  return res.json(response);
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
   * Start a passkey prompt for a change below. Takes the password, so a wrong one is refused before
   * the browser asks for the passkey; the change itself checks both again.
   */
  @Post('passkey-options')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async passkeyOptions(req: Request, res: Response, _next: NextFunction) {
    const {password} = UserSchemas.mfaPassword.parse(req.body);
    const user = await passwordUser(sessionUserId(res));
    await MfaService.confirmPassword(user, password);

    return res.json(await PasskeyService.authenticationOptions(user.id, 'confirm'));
  }

  /**
   * Start adding an authenticator app: returns the secret to scan. Nothing changes at login yet.
   * Confirming the code needs no password again: only this step creates the pending factor it
   * confirms.
   */
  @Post('totp')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async startTotp(req: Request, res: Response, _next: NextFunction) {
    requireAvailable();

    const {password, ...answer} = UserSchemas.mfaAddFactor.parse(req.body);
    const user = await passwordUser(sessionUserId(res));
    await MfaService.confirmAddingFactor(user, password, answer);

    return res.json(await MfaService.startTotpSetup(user.id, user.email));
  }

  /** Confirm the app with its first code. */
  @Post('totp/verify')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async verifyTotp(req: Request, res: Response, _next: NextFunction) {
    requireAvailable();

    const {code} = UserSchemas.mfaTotpVerify.parse(req.body);
    const user = await passwordUser(sessionUserId(res));

    return factorAdded(res, user, await MfaService.confirmTotpSetup(user.id, code), 'totp-added');
  }

  /** Start adding a passkey: returns what the browser needs to make one. */
  @Post('passkeys')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async startPasskey(req: Request, res: Response, _next: NextFunction) {
    requireAvailable();

    const {password, ...answer} = UserSchemas.mfaAddFactor.parse(req.body);
    const user = await passwordUser(sessionUserId(res));
    await MfaService.confirmAddingFactor(user, password, answer);

    return res.json(await MfaService.startPasskeySetup(user));
  }

  /** Store the passkey the browser made. As with the app, the step before it checked the password. */
  @Post('passkeys/verify')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async verifyPasskey(req: Request, res: Response, _next: NextFunction) {
    requireAvailable();

    const {passkey, name} = UserSchemas.mfaPasskeyVerify.parse(req.body);
    const user = await passwordUser(sessionUserId(res));

    return factorAdded(res, user, await MfaService.confirmPasskeySetup(user.id, passkey, name), 'passkey-added');
  }

  @Patch('passkeys/:id')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async renamePasskey(req: Request, res: Response, _next: NextFunction) {
    const {id} = UtilitySchemas.id.parse(req.params);
    const {name} = UserSchemas.mfaPasskeyRename.parse(req.body);
    await MfaService.renamePasskey(sessionUserId(res), id, name);

    return res.json({success: true});
  }

  /** Remove one factor. Like turning 2FA off, allowed even when TWO_FACTOR_ENABLED is off. */
  @Post('factors/:id/remove')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async removeFactor(req: Request, res: Response, _next: NextFunction) {
    const {id} = UtilitySchemas.id.parse(req.params);
    const {password, ...answer} = UserSchemas.mfaConfirm.parse(req.body);
    const user = await passwordUser(sessionUserId(res));
    await MfaService.confirmIdentity(user, password, answer);

    MfaService.notify(user, await MfaService.removeFactor(user.id, id));

    return res.json({success: true});
  }

  @Post('recovery-codes')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async regenerateRecoveryCodes(req: Request, res: Response, _next: NextFunction) {
    const {password, ...answer} = UserSchemas.mfaConfirm.parse(req.body);
    const user = await passwordUser(sessionUserId(res));
    await MfaService.confirmIdentity(user, password, answer);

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
    const {password, ...answer} = UserSchemas.mfaConfirm.parse(req.body);
    const user = await passwordUser(sessionUserId(res));
    await MfaService.confirmIdentity(user, password, answer);

    await MfaService.disable(user.id);

    MfaService.notify(user, 'disabled');

    return res.json({success: true});
  }
}
