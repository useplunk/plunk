import {createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, randomInt} from 'node:crypto';

import type {MfaFactor} from '@plunk/db';
import type {MfaStatus, MfaTotpSetup} from '@plunk/types';
import {Secret, TOTP} from 'otpauth';

import {
  TWO_FACTOR_ATTEMPT_LIMIT,
  TWO_FACTOR_ATTEMPT_WINDOW,
  TWO_FACTOR_ENABLED,
  TWO_FACTOR_ENCRYPTION_KEY,
} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {redis} from '../database/redis.js';
import {BadRequest, RateLimitError} from '../exceptions/index.js';

import {Keys} from './keys.js';

const ISSUER = 'Plunk';
const TOTP_PERIOD = 30;
const TOTP_DIGITS = 6;
// Accept the previous and next code as well, for phones whose clock has drifted (RFC 6238 §5.2)
const TOTP_WINDOW = 1;

const RECOVERY_CODE_COUNT = 10;
// No 0/o, 1/l/i: recovery codes get written down and typed back in. 31 symbols x 10 = ~49.5 bits.
const RECOVERY_CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const RECOVERY_CODE_LENGTH = 10;

const CHALLENGE_TTL_SECONDS = 300;
const CHALLENGE_MAX_ATTEMPTS = 5;

const SECRET_FORMAT_VERSION = 'v1';

export type MfaMethod = 'totp' | 'recovery';

export type SecondFactorResult = {ok: true; method: MfaMethod} | {ok: false};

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
  // ---------------------------------------------------------------------------
  // Secrets and codes
  // ---------------------------------------------------------------------------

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

  // ---------------------------------------------------------------------------
  // Status
  // ---------------------------------------------------------------------------

  /** Whether the user must answer a second factor at login. */
  public static async isEnabled(userId: string): Promise<boolean> {
    const factor = await prisma.mfaFactor.findFirst({
      where: {userId, verifiedAt: {not: null}},
      select: {id: true},
    });
    return factor !== null;
  }

  public static async status(userId: string): Promise<MfaStatus> {
    const [totp, recoveryCodesRemaining] = await Promise.all([
      prisma.mfaFactor.findFirst({
        where: {userId, type: 'TOTP', verifiedAt: {not: null}},
        select: {verifiedAt: true},
      }),
      prisma.mfaRecoveryCode.count({where: {userId, usedAt: null}}),
    ]);

    return {
      available: TWO_FACTOR_ENABLED,
      totpEnabled: totp !== null,
      totpEnabledAt: totp?.verifiedAt ?? null,
      recoveryCodesRemaining,
    };
  }

  // ---------------------------------------------------------------------------
  // Setup
  // ---------------------------------------------------------------------------

  /**
   * Start adding an authenticator app. The factor stays unverified, and so does not count at login,
   * until the user confirms a code from it. Starting again replaces an unfinished attempt.
   */
  public static async startTotpSetup(userId: string, email: string): Promise<MfaTotpSetup> {
    if (await this.isEnabled(userId)) {
      throw new BadRequest('Two-factor authentication is already turned on');
    }

    const secret = new Secret({size: 20}).base32;

    await prisma.$transaction([
      prisma.mfaFactor.deleteMany({where: {userId, type: 'TOTP', verifiedAt: null}}),
      prisma.mfaFactor.create({data: {userId, type: 'TOTP', secret: this.encrypt(secret)}}),
    ]);

    return {secret, uri: this.totp(secret, email).toString()};
  }

  /**
   * Confirm the authenticator app with its first code, which turns 2FA on, and issue recovery codes.
   * @returns The recovery codes, in plain text for the only time
   */
  public static async confirmTotpSetup(userId: string, code: string): Promise<string[]> {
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

    const recoveryCodes = this.generateRecoveryCodes();

    await prisma.$transaction([
      prisma.mfaFactor.update({where: {id: pending.id}, data: {verifiedAt: new Date()}}),
      prisma.mfaRecoveryCode.deleteMany({where: {userId}}),
      prisma.mfaRecoveryCode.createMany({
        data: recoveryCodes.map(c => ({userId, codeHash: this.hashRecoveryCode(c)})),
      }),
    ]);

    return recoveryCodes;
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

  // ---------------------------------------------------------------------------
  // Verification
  // ---------------------------------------------------------------------------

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
   * Check a second-factor answer against the user's confirmed factors. A 6-digit answer is treated
   * as an authenticator code, anything else as a recovery code. Counts towards the per-user limit;
   * pass `attemptReserved` when the caller already reserved this attempt (see confirmIdentity).
   */
  public static async verifySecondFactor(
    userId: string,
    code: string,
    {attemptReserved = false}: {attemptReserved?: boolean} = {},
  ): Promise<SecondFactorResult> {
    if (!attemptReserved) {
      await this.reserveAttempt(userId);
    }

    let result: SecondFactorResult = {ok: false};

    if (/^\d{6}$/.test(code.replace(/\s/g, ''))) {
      const factor = await prisma.mfaFactor.findFirst({where: {userId, type: 'TOTP', verifiedAt: {not: null}}});
      if (factor && (await this.consumeTotp(factor, code))) {
        result = {ok: true, method: 'totp'};
      }
    } else if (await this.consumeRecoveryCode(userId, code)) {
      result = {ok: true, method: 'recovery'};
    }

    if (result.ok) {
      await this.clearAttempts(userId);
    }

    return result;
  }

  // ---------------------------------------------------------------------------
  // Attempt limits
  // ---------------------------------------------------------------------------

  /**
   * Count an attempt before checking it, and refuse it if the user is over the limit. Counting
   * first, in one Redis transaction, is what makes the limit hold against many requests fired at
   * once: checking and counting separately would let a burst through before any of it was counted.
   * A right answer clears the count (clearAttempts), so only wrong ones add up.
   *
   * A per-challenge limit alone is not enough: anyone who has the password can start a new
   * challenge for every guess. This limit holds per user, across challenges and settings actions.
   */
  public static async reserveAttempt(userId: string): Promise<void> {
    const key = Keys.User.mfaAttempts(userId);
    // SET NX starts the window with its expiry only for the first attempt; INCR keeps that expiry.
    const results = await redis.multi().set(key, 0, 'EX', TWO_FACTOR_ATTEMPT_WINDOW, 'NX').incr(key).ttl(key).exec();
    const attempts = Number(results?.[1]?.[1] ?? 0);
    const ttl = Number(results?.[2]?.[1] ?? -1);

    if (attempts > TWO_FACTOR_ATTEMPT_LIMIT) {
      throw new RateLimitError(
        'Too many wrong codes. Try again in 15 minutes.',
        ttl > 0 ? ttl : TWO_FACTOR_ATTEMPT_WINDOW,
      );
    }
  }

  public static async clearAttempts(userId: string): Promise<void> {
    await redis.del(Keys.User.mfaAttempts(userId));
  }

  // ---------------------------------------------------------------------------
  // Login challenges
  // ---------------------------------------------------------------------------

  /** Record that this user got the password right and still owes a second factor. */
  public static async createChallenge(userId: string): Promise<string> {
    const challenge = randomBytes(32).toString('hex');
    const key = Keys.User.mfaChallenge(challenge);

    await redis.multi().hset(key, {userId, attempts: 0}).expire(key, CHALLENGE_TTL_SECONDS).exec();

    return challenge;
  }

  /**
   * Answer a login challenge. The challenge is spent on success, or after too many wrong answers.
   * @returns The user ID and the method used, or null when the answer was wrong
   */
  public static async answerChallenge(
    challenge: string,
    code: string,
  ): Promise<{userId: string; method: MfaMethod} | null> {
    const key = Keys.User.mfaChallenge(challenge);
    const userId = await redis.hget(key, 'userId');

    if (!userId) {
      throw new BadRequest('Your sign-in expired. Log in again.');
    }

    const attempts = await redis.hincrby(key, 'attempts', 1);

    if (attempts > CHALLENGE_MAX_ATTEMPTS) {
      await redis.del(key);
      throw new BadRequest('Too many incorrect codes. Log in again.');
    }

    const result = await this.verifySecondFactor(userId, code);

    if (!result.ok) {
      return null;
    }

    await redis.del(key);
    return {userId, method: result.method};
  }
}
