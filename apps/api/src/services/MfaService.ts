import {createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, randomInt} from 'node:crypto';

import type {MfaFactor, Prisma} from '@plunk/db';
import {sendPlatformEmail, TwoFactorChangedEmail} from '@plunk/email';
import type {PasskeyResponse} from '@plunk/shared';
import type {MfaMethod, MfaStatus, MfaTotpSetup} from '@plunk/types';
import type {PublicKeyCredentialCreationOptionsJSON} from '@simplewebauthn/server';
import type {Request} from 'express';
import {Secret, TOTP} from 'otpauth';
import * as React from 'react';
import signale from 'signale';

import {
  DASHBOARD_URI,
  LANDING_URI,
  PASSKEYS_AVAILABLE,
  TWO_FACTOR_ATTEMPT_LIMIT,
  TWO_FACTOR_ATTEMPT_WINDOW,
  TWO_FACTOR_ENABLED,
  TWO_FACTOR_ENCRYPTION_KEY,
} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {redis} from '../database/redis.js';
import {BadRequest, ErrorCode, HttpException, NotAuthenticated, NotFound, RateLimitError} from '../exceptions/index.js';
import {countAttempt} from '../utils/attempts.js';

import {Keys} from './keys.js';
import {PasskeyService, type PasskeyPurpose} from './PasskeyService.js';
import {SessionService} from './SessionService.js';
import {UserService} from './UserService.js';

const ISSUER = 'Plunk';
const TOTP_PERIOD = 30;
const TOTP_DIGITS = 6;
// Accept the previous and next code as well, for phones whose clock has drifted (RFC 6238 §5.2)
const TOTP_WINDOW = 1;

const RECOVERY_CODE_COUNT = 10;
// No 0/o, 1/l/i: recovery codes get written down and typed back in. 31 symbols x 10 = ~49.5 bits.
const RECOVERY_CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const RECOVERY_CODE_LENGTH = 10;

/** More than anyone needs, and it keeps the list a browser is sent short. */
const PASSKEY_LIMIT = 10;

const CHALLENGE_TTL_SECONDS = 300;
const CHALLENGE_MAX_ATTEMPTS = 5;

const SECRET_FORMAT_VERSION = 'v1';

/** An answer to the second step: a typed code, or a passkey. */
export interface SecondFactorAnswer {
  code?: string;
  passkey?: PasskeyResponse;
}

export type SecondFactorResult = {ok: true; method: MfaMethod} | {ok: false};

type TwoFactorEvent = React.ComponentProps<typeof TwoFactorChangedEmail>['event'];

const NOTICE_SUBJECTS: Record<TwoFactorEvent, string> = {
  'enabled': 'Two-factor authentication is on',
  'disabled': 'Two-factor authentication is off',
  'totp-added': 'An authenticator app was added',
  'totp-removed': 'Your authenticator app was removed',
  'passkey-added': 'A passkey was added',
  'passkey-removed': 'A passkey was removed',
  'recovery-codes-regenerated': 'New recovery codes were created',
  'recovery-code-used': 'A recovery code was used to sign in',
  'recovery-code-used-to-confirm': 'A recovery code was used to confirm a change',
};

/** What to say about a wrong answer in the settings. */
function wrongAnswer(answer: SecondFactorAnswer): BadRequest {
  return new BadRequest(
    answer.passkey ? 'That passkey didn’t work. Try again.' : 'That code didn’t work. Try the newest one.',
  );
}

/** How long a step-up answer counts for, in this session. */
export const STEP_UP_WINDOW_SECONDS = 5 * 60;

function stepUpKey(req: Request): string {
  const session = SessionService.id(req);
  if (!session) {
    throw new NotAuthenticated();
  }
  return Keys.ApiKey.stepUp(session);
}

/**
 * Separate keys for encryption and hashing, derived from the one configured key, so neither use
 * can leak anything about the other.
 */
function deriveKey(purpose: string): Buffer {
  const master = Buffer.from(TWO_FACTOR_ENCRYPTION_KEY, 'base64');
  return Buffer.from(hkdfSync('sha256', master, Buffer.alloc(0), `plunk-2fa-${purpose}`, 32));
}

function requireKey(): void {
  if (TWO_FACTOR_ENCRYPTION_KEY === '') {
    throw new BadRequest(
      'Two-factor authentication is not configured on this Plunk instance. Contact your administrator.',
    );
  }
}

export class MfaService {
  public static encrypt(plaintext: string): string {
    requireKey();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', deriveKey('totp-secret'), iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [SECRET_FORMAT_VERSION, iv.toString('base64'), tag.toString('base64'), ciphertext.toString('base64')].join(
      ':',
    );
  }

  public static decrypt(stored: string): string {
    requireKey();
    const [version, iv, tag, ciphertext] = stored.split(':');

    if (version !== SECRET_FORMAT_VERSION || !iv || !tag || !ciphertext) {
      throw new Error('Unrecognised two-factor secret format');
    }

    const decipher = createDecipheriv('aes-256-gcm', deriveKey('totp-secret'), Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64')), decipher.final()]).toString('utf8');
  }

  /** Lower-case and strip separators, so "ABCDE-FGHJK" and "abcde fghjk" match the same code. */
  public static normalizeRecoveryCode(code: string): string {
    return code.toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  public static hashRecoveryCode(code: string): string {
    requireKey();
    return createHmac('sha256', deriveKey('recovery-code')).update(this.normalizeRecoveryCode(code)).digest('hex');
  }

  /** Recovery codes in display form, xxxxx-xxxxx. */
  public static generateRecoveryCodes(): string[] {
    return Array.from({length: RECOVERY_CODE_COUNT}, () => {
      const chars = Array.from(
        {length: RECOVERY_CODE_LENGTH},
        () => RECOVERY_CODE_ALPHABET[randomInt(RECOVERY_CODE_ALPHABET.length)],
      ).join('');
      return `${chars.slice(0, 5)}-${chars.slice(5)}`;
    });
  }

  private static totp(secretBase32: string, label: string): TOTP {
    return new TOTP({
      issuer: ISSUER,
      label,
      algorithm: 'SHA1',
      digits: TOTP_DIGITS,
      period: TOTP_PERIOD,
      secret: Secret.fromBase32(secretBase32),
    });
  }

  /** Whether the user must answer a second factor at login. */
  public static async isEnabled(userId: string): Promise<boolean> {
    const factor = await prisma.mfaFactor.findFirst({
      where: {userId, verifiedAt: {not: null}},
      select: {id: true},
    });
    return factor !== null;
  }

  public static async status(userId: string): Promise<MfaStatus> {
    const [factors, recoveryCodesRemaining] = await Promise.all([
      prisma.mfaFactor.findMany({
        where: {userId, verifiedAt: {not: null}},
        select: {id: true, type: true, name: true, verifiedAt: true, createdAt: true, lastUsedAt: true},
        orderBy: {verifiedAt: 'asc'},
      }),
      prisma.mfaRecoveryCode.count({where: {userId, usedAt: null}}),
    ]);

    return {
      available: TWO_FACTOR_ENABLED,
      passkeysAvailable: TWO_FACTOR_ENABLED && PASSKEYS_AVAILABLE,
      factors: factors.map(factor => ({
        id: factor.id,
        type: factor.type === 'PASSKEY' ? 'passkey' : 'totp',
        name: factor.name,
        addedAt: factor.verifiedAt ?? factor.createdAt,
        lastUsedAt: factor.lastUsedAt,
      })),
      methods: this.methodsFor(factors),
      recoveryCodesRemaining,
    };
  }

  /** What the user can answer the second step with. Empty when they don't have to: 2FA is off. */
  public static async methods(userId: string): Promise<MfaMethod[]> {
    return this.methodsFor(
      await prisma.mfaFactor.findMany({where: {userId, verifiedAt: {not: null}}, select: {type: true}}),
    );
  }

  /** A passkey first: it takes one touch, and it can't be typed into a fake login page. */
  private static methodsFor(factors: Pick<MfaFactor, 'type'>[]): MfaMethod[] {
    if (factors.length === 0) {
      return [];
    }

    const has = (type: MfaFactor['type']) => factors.some(factor => factor.type === type);
    return [...(has('PASSKEY') ? ['passkey' as const] : []), ...(has('TOTP') ? ['totp' as const] : []), 'recovery'];
  }

  /**
   * Start adding an authenticator app. The factor stays unverified, and so does not count at login,
   * until the user confirms a code from it. Starting again replaces an unfinished attempt.
   */
  public static async startTotpSetup(userId: string, email: string): Promise<MfaTotpSetup> {
    if ((await this.methods(userId)).includes('totp')) {
      throw new BadRequest('You already have an authenticator app. Remove it first to add another.');
    }

    const secret = new Secret({size: 20}).base32;

    await prisma.$transaction([
      prisma.mfaFactor.deleteMany({where: {userId, type: 'TOTP', verifiedAt: null}}),
      prisma.mfaFactor.create({data: {userId, type: 'TOTP', secret: this.encrypt(secret)}}),
    ]);

    return {secret, uri: this.totp(secret, email).toString()};
  }

  /**
   * Confirm the authenticator app with its first code, which turns 2FA on.
   * @returns As `addFactor`
   */
  public static async confirmTotpSetup(userId: string, code: string): Promise<string[] | null> {
    const pending = await prisma.mfaFactor.findFirst({
      where: {userId, type: 'TOTP', verifiedAt: null},
      orderBy: {createdAt: 'desc'},
    });

    if (!pending) {
      throw new BadRequest('Start setting up your authenticator app first');
    }

    await this.reserveAttempt(userId);

    if (!(await this.consumeTotp(pending, code))) {
      throw new BadRequest('That code didn’t work. Try the newest one.');
    }

    await this.clearAttempts(userId);

    return this.addFactor(userId, tx => tx.mfaFactor.update({where: {id: pending.id}, data: {verifiedAt: new Date()}}));
  }

  /** Start adding a passkey. Like the authenticator app, it does nothing until it is confirmed. */
  public static async startPasskeySetup(user: {
    id: string;
    email: string;
  }): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const passkeys = await prisma.mfaFactor.count({where: {userId: user.id, type: 'PASSKEY'}});

    if (passkeys >= PASSKEY_LIMIT) {
      throw new BadRequest(`You can have ${PASSKEY_LIMIT} passkeys. Remove one first to add another.`);
    }

    return PasskeyService.registrationOptions(user);
  }

  /**
   * Store the passkey the browser made, which turns 2FA on.
   * @returns As `addFactor`
   */
  public static async confirmPasskeySetup(
    userId: string,
    response: PasskeyResponse,
    name: string,
  ): Promise<string[] | null> {
    const passkey = await PasskeyService.register(userId, response);

    if (!passkey) {
      throw new BadRequest('That passkey couldn’t be added. Close this and start again.');
    }

    // The password (and any existing factor) was right: startPasskeySetup is the only way here
    await this.clearAttempts(userId);

    return this.addFactor(userId, tx =>
      tx.mfaFactor.create({data: {...passkey, userId, type: 'PASSKEY', name, verifiedAt: new Date()}}),
    );
  }

  /**
   * Add a confirmed factor. The first one turns 2FA on and comes with recovery codes. Later ones
   * leave the codes alone, because the user has already saved them. The user's row is locked, so of
   * two factors confirmed at once only one counts as the first.
   * @returns New recovery codes, in plain text for the only time, or null when the user has them
   */
  private static async addFactor(
    userId: string,
    add: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ): Promise<string[] | null> {
    return prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
      const isFirst = (await tx.mfaFactor.count({where: {userId, verifiedAt: {not: null}}})) === 0;

      await add(tx);

      if (!isFirst) {
        return null;
      }

      const recoveryCodes = this.generateRecoveryCodes();
      await tx.mfaRecoveryCode.deleteMany({where: {userId}});
      await tx.mfaRecoveryCode.createMany({
        data: recoveryCodes.map(c => ({userId, codeHash: this.hashRecoveryCode(c)})),
      });
      return recoveryCodes;
    });
  }

  public static async renamePasskey(userId: string, factorId: string, name: string): Promise<void> {
    const {count} = await prisma.mfaFactor.updateMany({
      where: {id: factorId, userId, type: 'PASSKEY'},
      data: {name},
    });

    if (count === 0) {
      throw new NotFound('passkey');
    }
  }

  /**
   * Remove one factor. Removing the last one turns 2FA off. Callers confirm the user's identity first.
   * @returns What to tell the user about
   */
  public static async removeFactor(
    userId: string,
    factorId: string,
  ): Promise<'disabled' | 'totp-removed' | 'passkey-removed'> {
    return prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
      const factor = await tx.mfaFactor.findFirst({where: {id: factorId, userId, verifiedAt: {not: null}}});

      if (!factor) {
        throw new NotFound('second factor');
      }

      await tx.mfaFactor.delete({where: {id: factor.id}});

      if ((await tx.mfaFactor.count({where: {userId, verifiedAt: {not: null}}})) > 0) {
        return factor.type === 'PASSKEY' ? 'passkey-removed' : 'totp-removed';
      }

      await tx.mfaRecoveryCode.deleteMany({where: {userId}});
      return 'disabled';
    });
  }

  /** Replace every recovery code. Callers check the password and a second factor first. */
  public static async regenerateRecoveryCodes(userId: string): Promise<string[]> {
    const recoveryCodes = this.generateRecoveryCodes();

    await prisma.$transaction([
      prisma.mfaRecoveryCode.deleteMany({where: {userId}}),
      prisma.mfaRecoveryCode.createMany({
        data: recoveryCodes.map(c => ({userId, codeHash: this.hashRecoveryCode(c)})),
      }),
    ]);

    return recoveryCodes;
  }

  /** Turn 2FA off: remove every factor and recovery code. Callers check the password and a second factor first. */
  public static async disable(userId: string): Promise<void> {
    await prisma.$transaction([
      prisma.mfaFactor.deleteMany({where: {userId}}),
      prisma.mfaRecoveryCode.deleteMany({where: {userId}}),
    ]);
  }

  /**
   * Check a TOTP code against a factor and mark its time step used. The step only moves forward,
   * in one conditional update, so the same code cannot be accepted twice, even by two concurrent
   * requests.
   */
  private static async consumeTotp(factor: MfaFactor, code: string): Promise<boolean> {
    if (!factor.secret) {
      return false;
    }

    const token = code.replace(/\s/g, '');
    if (!/^\d{6}$/.test(token)) {
      return false;
    }

    const now = Date.now();
    const delta = this.totp(this.decrypt(factor.secret), '').validate({token, timestamp: now, window: TOTP_WINDOW});

    if (delta === null) {
      return false;
    }

    const step = Math.floor(now / 1000 / TOTP_PERIOD) + delta;

    const {count} = await prisma.mfaFactor.updateMany({
      where: {id: factor.id, OR: [{lastUsedStep: null}, {lastUsedStep: {lt: step}}]},
      data: {lastUsedStep: step, lastUsedAt: new Date(now)},
    });

    return count === 1;
  }

  /** Use up a recovery code. One conditional update, so a code works exactly once. */
  private static async consumeRecoveryCode(userId: string, code: string): Promise<boolean> {
    if (this.normalizeRecoveryCode(code).length !== RECOVERY_CODE_LENGTH) {
      return false;
    }

    const {count} = await prisma.mfaRecoveryCode.updateMany({
      where: {userId, codeHash: this.hashRecoveryCode(code), usedAt: null},
      data: {usedAt: new Date()},
    });

    return count === 1;
  }

  /**
   * Check an answer to the second step against the user's confirmed factors. A 6-digit code is
   * treated as an authenticator code, any other code as a recovery code.
   *
   * Only codes count towards the per-user limit: a passkey can't be guessed, and it should still
   * work while someone else's guesses have the codes locked.
   */
  public static async verifySecondFactor(
    userId: string,
    answer: SecondFactorAnswer,
    purpose: Exclude<PasskeyPurpose, 'register'>,
  ): Promise<SecondFactorResult> {
    if (!answer.passkey) {
      await this.reserveAttempt(userId);
    }
    return this.checkSecondFactor(userId, answer, purpose);
  }

  /** Check the password before a change to 2FA, counting towards the same limit as codes. */
  public static async confirmPassword(user: {id: string; password: string}, password: string): Promise<void> {
    await this.reserveAttempt(user.id);

    if (!(await UserService.verifyPassword(user, password))) {
      throw new BadRequest('That password is incorrect');
    }
  }

  /**
   * Re-authentication for actions that weaken or reset 2FA: a stolen session alone must not be
   * enough. One attempt covers the password and the second factor together, counted before either is
   * checked, and the password is checked first, so a wrong password never uses up a recovery code.
   */
  public static async confirmIdentity(
    user: {id: string; password: string},
    password: string,
    answer: SecondFactorAnswer,
  ): Promise<void> {
    if (!(await this.isEnabled(user.id))) {
      throw new BadRequest('Two-factor authentication is not turned on');
    }

    await this.confirmPassword(user, password);

    if (!(await this.checkSecondFactor(user.id, answer, 'confirm')).ok) {
      throw wrongAnswer(answer);
    }
  }

  /**
   * Re-authentication for adding a factor, so a stolen session can't put the attacker's device on
   * the account. The first one needs only the password: there is nothing else to confirm with yet.
   */
  public static async confirmAddingFactor(
    user: {id: string; password: string},
    password: string,
    answer: SecondFactorAnswer,
  ): Promise<void> {
    if (await this.isEnabled(user.id)) {
      await this.confirmIdentity(user, password, answer);
    } else {
      await this.confirmPassword(user, password);
    }
  }

  /**
   * Tell the user their second factor changed, or that a recovery code was spent: a change they
   * didn't make means someone else has their session or password.
   */
  public static notify(user: {id: string; email: string}, event: TwoFactorEvent): void {
    void (async () => {
      const recoveryCodesRemaining = event.startsWith('recovery-code-used')
        ? (await this.status(user.id)).recoveryCodesRemaining
        : undefined;

      await sendPlatformEmail(
        user.email,
        NOTICE_SUBJECTS[event],
        React.createElement(TwoFactorChangedEmail, {
          event,
          recoveryCodesRemaining,
          accountUrl: `${DASHBOARD_URI}/account`,
          landingUrl: LANDING_URI,
        }),
      );
    })().catch(error => signale.error('[MFA] Failed to send a two-factor notice:', error));
  }

  /**
   * Throw 403 STEP_UP_REQUIRED unless this session answered a code in the last five minutes, for
   * actions that hand out access: creating, rolling and revoking API keys, widening one, and
   * adding or promoting team members. Without it a stolen session could add a no-2FA account as
   * admin and mint keys from there. Passes for users without 2FA (there is nothing to ask for).
   *
   * The window means an incident (revoking several keys) doesn't need a fresh code per action; a
   * code can't be reused within its 30 seconds anyway. It is tied to the session, so another
   * session doesn't inherit it. Call it after the admin check, so members are not asked for a
   * code for something they can't do anyway.
   */
  public static async requireRecentStepUp(req: Request, userId: string): Promise<void> {
    if (!(await this.isEnabled(userId))) {
      return;
    }

    if ((await redis.exists(stepUpKey(req))) === 1) {
      return;
    }

    throw new HttpException(403, 'Confirm with your second factor to continue.', ErrorCode.STEP_UP_REQUIRED);
  }

  /** Open the step-up window for this session, after a correct code. */
  public static async recordStepUp(req: Request): Promise<Date> {
    await redis.set(stepUpKey(req), '1', 'EX', STEP_UP_WINDOW_SECONDS);
    return new Date(Date.now() + STEP_UP_WINDOW_SECONDS * 1000);
  }

  private static async checkSecondFactor(
    userId: string,
    {code, passkey}: SecondFactorAnswer,
    purpose: Exclude<PasskeyPurpose, 'register'>,
  ): Promise<SecondFactorResult> {
    let result: SecondFactorResult = {ok: false};

    if (passkey) {
      if (await PasskeyService.verify(userId, passkey, purpose)) {
        result = {ok: true, method: 'passkey'};
      }
    } else if (code && /^\d{6}$/.test(code.replace(/\s/g, ''))) {
      const factor = await prisma.mfaFactor.findFirst({where: {userId, type: 'TOTP', verifiedAt: {not: null}}});
      if (factor && (await this.consumeTotp(factor, code))) {
        result = {ok: true, method: 'totp'};
      }
    } else if (code && (await this.consumeRecoveryCode(userId, code))) {
      result = {ok: true, method: 'recovery'};
    }

    if (result.ok) {
      await this.clearAttempts(userId);
    }

    return result;
  }

  /**
   * Count an attempt before checking it, and refuse it if the user is over the limit (see
   * countAttempt). A right answer clears the count (clearAttempts), so only wrong ones add up.
   *
   * A per-challenge limit alone is not enough: anyone who has the password can start a new
   * challenge for every guess. This limit holds per user, across challenges and settings actions.
   */
  public static async reserveAttempt(userId: string): Promise<void> {
    const {allowed, retryAfter} = await countAttempt(
      Keys.User.mfaAttempts(userId),
      TWO_FACTOR_ATTEMPT_LIMIT,
      TWO_FACTOR_ATTEMPT_WINDOW,
    );

    if (!allowed) {
      throw new RateLimitError('Too many wrong codes. Try again in 15 minutes.', retryAfter);
    }
  }

  public static async clearAttempts(userId: string): Promise<void> {
    await redis.del(Keys.User.mfaAttempts(userId));
  }

  /** Record that this user got the password right and still owes a second factor. */
  public static async createChallenge(userId: string): Promise<string> {
    const challenge = randomBytes(32).toString('hex');
    const key = Keys.User.mfaChallenge(challenge);

    await redis.multi().hset(key, {userId, attempts: 0}).expire(key, CHALLENGE_TTL_SECONDS).exec();

    return challenge;
  }

  /** Start the passkey prompt for a login challenge. Doesn't count as an attempt: nothing is guessed. */
  public static async challengePasskeyOptions(challenge: string) {
    return PasskeyService.authenticationOptions(await this.challengeUser(challenge), 'login');
  }

  private static async challengeUser(challenge: string): Promise<string> {
    const userId = await redis.hget(Keys.User.mfaChallenge(challenge), 'userId');

    if (!userId) {
      throw new BadRequest('Your sign-in expired. Log in again.');
    }

    return userId;
  }

  /**
   * Answer a login challenge. The challenge is spent on success, or after too many wrong answers.
   * @returns The user ID and the method used, or null when the answer was wrong
   */
  public static async answerChallenge(
    challenge: string,
    answer: SecondFactorAnswer,
  ): Promise<{userId: string; method: MfaMethod} | null> {
    const key = Keys.User.mfaChallenge(challenge);
    const userId = await this.challengeUser(challenge);

    const attempts = await redis.hincrby(key, 'attempts', 1);

    if (attempts > CHALLENGE_MAX_ATTEMPTS) {
      await redis.del(key);
      throw new BadRequest('Too many incorrect attempts. Log in again.');
    }

    const result = await this.verifySecondFactor(userId, answer, 'login');

    if (!result.ok) {
      return null;
    }

    await redis.del(key);
    return {userId, method: result.method};
  }
}
