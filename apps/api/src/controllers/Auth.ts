import {EmailVerificationEmail, PasswordResetEmail, sendPlatformEmail} from '@plunk/email';
import {AuthenticationSchemas} from '@plunk/shared';
import type {LoginMfaRequired} from '@plunk/types';
import type {NextFunction, Request, Response} from 'express';
import * as React from 'react';

import {
  AUTHENTIK_OAUTH_ENABLED,
  DASHBOARD_URI,
  DISABLE_SIGNUPS,
  EMAIL_VERIFICATION_RATE_LIMIT,
  EMAIL_VERIFICATION_RATE_WINDOW,
  GITHUB_OAUTH_ENABLED,
  GOOGLE_OAUTH_ENABLED,
  LANDING_URI,
  PASSWORD_RESET_RATE_LIMIT,
  PASSWORD_RESET_RATE_WINDOW,
  PLUNK_ENABLED,
  VERIFY_EMAIL_ON_SIGNUP,
} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {BadRequest, ErrorCode, HttpException, NotAuthenticated, RateLimitError} from '../exceptions/index.js';
import {assertTrustedOrigin, parseJwt} from '../middleware/auth.js';
import {EmailVerificationService} from '../services/EmailVerificationService.js';
import {Keys} from '../services/keys.js';
import {MfaService} from '../services/MfaService.js';
import {NtfyService} from '../services/NtfyService.js';
import {SessionService} from '../services/SessionService.js';
import {TurnstileService} from '../services/TurnstileService.js';
import {UserService} from '../services/UserService.js';
import {countAttempt} from '../utils/attempts.js';
import {CatchAsync} from '../utils/asyncHandler.js';
import {Controller, Get, Post} from '../utils/routing.js';

const CAPTCHA_FAILED_MESSAGE = 'Captcha verification failed. Please try again.';

/** Sign the user in and answer the sign-in request. */
function startSession(res: Response, user: {id: string; email: string}) {
  return SessionService.start(res, user.id).json({success: true, data: {id: user.id, email: user.email}});
}

/** Send the link that confirms a new account's address. */
async function sendVerificationEmail(user: {id: string; email: string}) {
  const token = await UserService.issueToken('emailVerification', user);

  await sendPlatformEmail(
    user.email,
    'Verify your email address',
    React.createElement(EmailVerificationEmail, {
      verificationUrl: `${DASHBOARD_URI}/auth/verify-email?token=${token}`,
      landingUrl: LANDING_URI,
    }),
  );
}

@Controller('auth')
export class Auth {
  @Post('login')
  @CatchAsync
  public async login(req: Request, res: Response, _next: NextFunction) {
    const {email, password, captchaToken} = AuthenticationSchemas.login.parse(req.body);

    if (!(await TurnstileService.verify(captchaToken))) {
      throw new BadRequest(CAPTCHA_FAILED_MESSAGE);
    }

    // From the database, not the cache: a password changed a moment ago must be the one checked
    const user = await UserService.withPassword({email});

    if (!user || !(await UserService.verifyPassword(user, password))) {
      throw new HttpException(401, 'Incorrect email or password', ErrorCode.INVALID_CREDENTIALS);
    }

    // Checked on every login, not only while TWO_FACTOR_ENABLED is on, so turning the flag off
    // never silently drops a second factor someone set up.
    const methods = await MfaService.methods(user.id);

    if (methods.length > 0) {
      const response: LoginMfaRequired = {
        success: 'mfa',
        data: {challenge: await MfaService.createChallenge(user.id), methods},
      };
      return res.json(response);
    }

    return startSession(res, user);
  }

  /** Start the passkey prompt for the second step. The challenge proves the password was right. */
  @Post('login/mfa/passkey')
  @CatchAsync
  public async loginMfaPasskey(req: Request, res: Response, _next: NextFunction) {
    const {challenge} = AuthenticationSchemas.loginMfaPasskey.parse(req.body);

    return res.json(await MfaService.challengePasskeyOptions(challenge));
  }

  @Post('login/mfa')
  @CatchAsync
  public async loginMfa(req: Request, res: Response, _next: NextFunction) {
    const {challenge, ...secondFactor} = AuthenticationSchemas.loginMfa.parse(req.body);

    const answer = await MfaService.answerChallenge(challenge, secondFactor);

    if (!answer) {
      throw new HttpException(
        401,
        `That ${secondFactor.passkey ? 'passkey' : 'code'} didn’t work. Try again.`,
        ErrorCode.INVALID_CREDENTIALS,
      );
    }

    const user = await UserService.id(answer.userId);

    if (!user) {
      throw new NotAuthenticated();
    }

    if (answer.method === 'recovery') {
      MfaService.notify(user, 'recovery-code-used');
    }

    return startSession(res, user);
  }

  @Post('signup')
  @CatchAsync
  public async signup(req: Request, res: Response, _next: NextFunction) {
    if (DISABLE_SIGNUPS) {
      throw new HttpException(403, 'New user signups are currently disabled');
    }

    const {email, password, captchaToken} = AuthenticationSchemas.signup.parse(req.body);

    if (!(await TurnstileService.verify(captchaToken))) {
      throw new BadRequest(CAPTCHA_FAILED_MESSAGE);
    }

    // Verify email is valid and not disposable/plus-addressed (if verification enabled)
    if (VERIFY_EMAIL_ON_SIGNUP) {
      const verification = await EmailVerificationService.verifyEmail(email);

      if (
        verification.isDisposable ||
        verification.isPlusAddressed ||
        !verification.domainExists ||
        !verification.hasMxRecords
      ) {
        const reasons: string[] = [];
        if (verification.isDisposable) reasons.push('disposable email');
        if (verification.isPlusAddressed) reasons.push('plus addressing');
        if (!verification.domainExists) reasons.push('domain does not exist');
        if (!verification.hasMxRecords) reasons.push('no MX records');

        await NtfyService.notifyFailedSignupAttempt(email, reasons);

        throw new BadRequest('This email address cannot be used for signup');
      }
    }

    const user = await UserService.create({email, type: 'PASSWORD', password});

    if (PLUNK_ENABLED) {
      await sendVerificationEmail(user);
    }

    return startSession(res, user);
  }

  @Post('logout')
  @CatchAsync
  public async logout(req: Request, res: Response, _next: NextFunction) {
    // Logout reads no session, so it bypasses parseJwt; check the origin here so other sites cannot sign users out
    assertTrustedOrigin(req);

    return SessionService.end(res).json(true);
  }

  @Get('oauth-config')
  @CatchAsync
  public oauthConfig(req: Request, res: Response) {
    return res.json({
      success: true,
      data: {
        authentik: AUTHENTIK_OAUTH_ENABLED,
        github: GITHUB_OAUTH_ENABLED,
        google: GOOGLE_OAUTH_ENABLED,
      },
    });
  }

  @Post('verify-email')
  @CatchAsync
  public async verifyEmail(req: Request, res: Response, _next: NextFunction) {
    const {token} = AuthenticationSchemas.verifyEmail.parse(req.body);

    const {userId} = await UserService.consumeToken('emailVerification', token);

    const user = await prisma.user.update({
      where: {id: userId},
      data: {emailVerified: true},
      select: {id: true, email: true},
    });
    await UserService.invalidate(user);

    return res.json({success: true, data: {message: 'Email verified successfully'}});
  }

  @Post('request-verification')
  @CatchAsync
  public async requestVerification(req: Request, res: Response, _next: NextFunction) {
    const userId = parseJwt(req);
    const user = await UserService.id(userId);

    if (!user) {
      throw new NotAuthenticated();
    }

    if (user.emailVerified) {
      return res.json({success: true, data: {message: 'Email already verified'}});
    }

    const attempt = await countAttempt(
      Keys.User.emailVerificationRateLimit(userId),
      EMAIL_VERIFICATION_RATE_LIMIT,
      EMAIL_VERIFICATION_RATE_WINDOW,
    );

    if (!attempt.allowed) {
      throw new RateLimitError('Too many verification emails sent. Please try again later.', attempt.retryAfter);
    }

    await sendVerificationEmail(user);

    return res.json({success: true, data: {message: 'Verification email sent'}});
  }

  @Post('request-password-reset')
  @CatchAsync
  public async requestPasswordReset(req: Request, res: Response, _next: NextFunction) {
    const {email} = AuthenticationSchemas.requestPasswordReset.parse(req.body);

    // Counted for every address asked about, so the answer's timing does not say which exist
    const attempt = await countAttempt(
      Keys.User.passwordResetRateLimit(UserService.normalizeEmail(email)),
      PASSWORD_RESET_RATE_LIMIT,
      PASSWORD_RESET_RATE_WINDOW,
    );

    const user = attempt.allowed ? await UserService.email(email) : null;

    // Only password accounts get a link (also one that never set a password); the answer is the same either way
    if (user?.type === 'PASSWORD') {
      const token = await UserService.issueToken('passwordReset', user);

      await sendPlatformEmail(
        user.email,
        'Reset your password',
        React.createElement(PasswordResetEmail, {
          resetUrl: `${DASHBOARD_URI}/auth/reset-password?token=${token}`,
          landingUrl: LANDING_URI,
        }),
      );
    }

    // Always return success (prevent enumeration)
    return res.json({success: true, data: {message: 'If that email exists, a reset link has been sent'}});
  }

  @Post('reset-password')
  @CatchAsync
  public async resetPassword(req: Request, res: Response, _next: NextFunction) {
    const {token, newPassword} = AuthenticationSchemas.resetPassword.parse(req.body);

    const {userId} = await UserService.consumeToken('passwordReset', token);

    const user = await prisma.user.findUnique({where: {id: userId}, select: {id: true, email: true, type: true}});

    if (!user || user.type !== 'PASSWORD') {
      throw new BadRequest('Invalid reset token');
    }

    await UserService.setPassword(user, newPassword);

    return res.json({success: true, data: {message: 'Password reset successfully'}});
  }
}
