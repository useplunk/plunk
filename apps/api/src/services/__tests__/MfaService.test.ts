import {Secret, TOTP} from 'otpauth';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {MfaService} from '../MfaService';
import {factories, getPrismaClient} from '../../../../../test/helpers';

vi.mock('../../app/constants.js', async () => {
  const actual = await vi.importActual('../../app/constants.js');
  return {
    ...actual,
    TWO_FACTOR_ENABLED: true,
    // 32 bytes of 0x01, base64-encoded
    TWO_FACTOR_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  };
});

/** A code from the user's authenticator app, `stepsAhead` 30-second steps from now. */
function appCode(secret: string, stepsAhead = 0): string {
  const totp = new TOTP({secret: Secret.fromBase32(secret), algorithm: 'SHA1', digits: 6, period: 30});
  return totp.generate({timestamp: Date.now() + stepsAhead * 30_000});
}

/** A 6-digit code that is not the current one for this secret. */
function wrongCode(secret: string): string {
  const right = new Set([-1, 0, 1].map(step => appCode(secret, step)));
  for (let i = 0; ; i++) {
    const candidate = String(i).padStart(6, '0');
    if (!right.has(candidate)) return candidate;
  }
}

describe('MfaService', () => {
  const prisma = getPrismaClient();
  let userId: string;

  beforeEach(async () => {
    const user = await factories.createUser();
    userId = user.id;
  });

  /** Set up and confirm an authenticator app, as the account page does. */
  async function enable() {
    const {secret} = await MfaService.startTotpSetup(userId, 'user@example.com');
    const recoveryCodes = await MfaService.confirmTotpSetup(userId, appCode(secret));
    return {secret, recoveryCodes};
  }

  describe('secret storage', () => {
    it('round-trips through encryption', () => {
      const stored = MfaService.encrypt('JBSWY3DPEHPK3PXP');
      expect(stored.startsWith('v1:')).toBe(true);
      expect(stored).not.toContain('JBSWY3DPEHPK3PXP');
      expect(MfaService.decrypt(stored)).toBe('JBSWY3DPEHPK3PXP');
    });

    it('refuses a tampered ciphertext', () => {
      const [version, iv, tag, ciphertext] = MfaService.encrypt('JBSWY3DPEHPK3PXP').split(':');
      const flipped = Buffer.from(ciphertext!, 'base64');
      flipped[0] = flipped[0]! ^ 1;
      expect(() => MfaService.decrypt([version, iv, tag, flipped.toString('base64')].join(':'))).toThrow();
    });

    it('stores the secret encrypted and the recovery codes hashed', async () => {
      const {secret, recoveryCodes} = await enable();

      const factor = await prisma.mfaFactor.findFirstOrThrow({where: {userId}});
      expect(factor.secret).not.toContain(secret);

      const rows = await prisma.mfaRecoveryCode.findMany({where: {userId}});
      expect(rows).toHaveLength(10);
      for (const code of recoveryCodes) {
        expect(rows.some(row => row.codeHash.includes(MfaService.normalizeRecoveryCode(code)))).toBe(false);
      }
    });
  });

  describe('recovery codes', () => {
    it('generates 10 distinct codes in xxxxx-xxxxx form without look-alike characters', () => {
      const codes = MfaService.generateRecoveryCodes();
      expect(codes).toHaveLength(10);
      expect(new Set(codes).size).toBe(10);
      for (const code of codes) {
        expect(code).toMatch(/^[a-hjkmnp-z2-9]{5}-[a-hjkmnp-z2-9]{5}$/);
      }
    });

    it('matches regardless of case and separators', () => {
      expect(MfaService.hashRecoveryCode('ABCDE fghjk')).toBe(MfaService.hashRecoveryCode('abcde-fghjk'));
    });
  });

  describe('setup', () => {
    it('does not count at login until the first code is confirmed', async () => {
      const {secret, uri} = await MfaService.startTotpSetup(userId, 'user@example.com');

      expect(uri).toContain('otpauth://totp/Plunk:user%40example.com');
      expect(uri).toContain(`secret=${secret}`);
      expect(await MfaService.isEnabled(userId)).toBe(false);

      await MfaService.confirmTotpSetup(userId, appCode(secret));
      expect(await MfaService.isEnabled(userId)).toBe(true);
    });

    it('rejects a wrong confirmation code and stays off', async () => {
      const {secret} = await MfaService.startTotpSetup(userId, 'user@example.com');

      await expect(MfaService.confirmTotpSetup(userId, wrongCode(secret))).rejects.toThrow('didn’t work');
      expect(await MfaService.isEnabled(userId)).toBe(false);
    });

    it('replaces an unfinished setup when started again', async () => {
      const first = await MfaService.startTotpSetup(userId, 'user@example.com');
      const second = await MfaService.startTotpSetup(userId, 'user@example.com');

      expect(await prisma.mfaFactor.count({where: {userId}})).toBe(1);
      await expect(MfaService.confirmTotpSetup(userId, appCode(first.secret, 0))).rejects.toThrow();
      await MfaService.confirmTotpSetup(userId, appCode(second.secret, 1));
      expect(await MfaService.isEnabled(userId)).toBe(true);
    });

    it('refuses to start again once enabled', async () => {
      await enable();
      await expect(MfaService.startTotpSetup(userId, 'user@example.com')).rejects.toThrow('already turned on');
    });
  });

  describe('verifySecondFactor', () => {
    it('accepts the next authenticator code but never the same one twice', async () => {
      const {secret} = await enable();
      const code = appCode(secret, 1);

      expect(await MfaService.verifySecondFactor(userId, code)).toEqual({ok: true, method: 'totp'});
      expect(await MfaService.verifySecondFactor(userId, code)).toEqual({ok: false});
    });

    it('rejects the code already used to confirm setup', async () => {
      const {secret} = await MfaService.startTotpSetup(userId, 'user@example.com');
      const code = appCode(secret);
      await MfaService.confirmTotpSetup(userId, code);

      expect(await MfaService.verifySecondFactor(userId, code)).toEqual({ok: false});
    });

    it('accepts each recovery code exactly once', async () => {
      const {recoveryCodes} = await enable();
      const code = recoveryCodes[0]!.toUpperCase();

      expect(await MfaService.verifySecondFactor(userId, code)).toEqual({ok: true, method: 'recovery'});
      expect(await MfaService.verifySecondFactor(userId, code)).toEqual({ok: false});
      expect((await MfaService.status(userId)).recoveryCodesRemaining).toBe(9);
    });

    it('does not accept another user’s recovery code', async () => {
      const {recoveryCodes} = await enable();
      const other = await factories.createUser();

      expect(await MfaService.verifySecondFactor(other.id, recoveryCodes[0]!)).toEqual({ok: false});
    });

    it('locks the user out after too many wrong answers, even for a right one', async () => {
      const {secret} = await enable();

      for (let i = 0; i < 10; i++) {
        await MfaService.verifySecondFactor(userId, wrongCode(secret));
      }

      await expect(MfaService.verifySecondFactor(userId, appCode(secret, 1))).rejects.toThrow('Too many');
    });

    it('holds the limit when many wrong answers arrive at once', async () => {
      const {secret} = await enable();

      // Fired together, as an attacker would: every one is counted before any is checked.
      const results = await Promise.allSettled(
        Array.from({length: 25}, () => MfaService.verifySecondFactor(userId, wrongCode(secret))),
      );

      expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(10);
      expect(results.filter(r => r.status === 'rejected')).toHaveLength(15);
    });

    it('clears the count after a right answer', async () => {
      const {secret} = await enable();

      for (let i = 0; i < 9; i++) {
        await MfaService.verifySecondFactor(userId, wrongCode(secret));
      }
      expect(await MfaService.verifySecondFactor(userId, appCode(secret, 1))).toEqual({ok: true, method: 'totp'});

      // A fresh allowance: these are checked, not refused.
      for (let i = 0; i < 5; i++) {
        expect(await MfaService.verifySecondFactor(userId, wrongCode(secret))).toEqual({ok: false});
      }
    });
  });

  describe('login challenges', () => {
    it('signs in with a right code and cannot be reused', async () => {
      const {secret} = await enable();
      const challenge = await MfaService.createChallenge(userId);

      expect(await MfaService.answerChallenge(challenge, appCode(secret, 1))).toEqual({userId, method: 'totp'});
      await expect(MfaService.answerChallenge(challenge, appCode(secret, 1))).rejects.toThrow('expired');
    });

    it('allows a retry after a wrong code, then gives up after five', async () => {
      const {secret} = await enable();
      const challenge = await MfaService.createChallenge(userId);

      for (let i = 0; i < 5; i++) {
        expect(await MfaService.answerChallenge(challenge, wrongCode(secret))).toBeNull();
      }

      await expect(MfaService.answerChallenge(challenge, appCode(secret, 1))).rejects.toThrow('Log in again');
    });

    it('rejects an unknown challenge', async () => {
      await expect(MfaService.answerChallenge('0'.repeat(64), '123456')).rejects.toThrow('expired');
    });
  });

  describe('disable', () => {
    it('removes the factor and every recovery code', async () => {
      await enable();
      await MfaService.disable(userId);

      expect(await MfaService.isEnabled(userId)).toBe(false);
      expect(await prisma.mfaRecoveryCode.count({where: {userId}})).toBe(0);
    });
  });
});
