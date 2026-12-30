import {Secret, TOTP} from 'otpauth';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {MfaService} from '../MfaService';
import {DASHBOARD_URI, PASSKEY_RP_ID} from '../../app/constants';
import {PasskeyService} from '../PasskeyService';
import {UserService} from '../UserService';
import {factories, getPrismaClient} from '../../../../../test/helpers';
import {SoftwarePasskey} from '../../../../../test/helpers/passkey';

vi.mock('../../app/constants.js', async () => {
  const actual = await vi.importActual('../../app/constants.js');
  return {
    ...actual,
    TWO_FACTOR_ENABLED: true,
    PASSKEYS_AVAILABLE: true,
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

const origin = new URL(DASHBOARD_URI).origin;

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
    const recoveryCodes = (await MfaService.confirmTotpSetup(userId, appCode(secret)))!;
    return {secret, recoveryCodes};
  }

  /** Add a passkey, as the account page does. */
  async function addPasskey(name = 'MacBook', forUser = userId) {
    const passkey = new SoftwarePasskey(PASSKEY_RP_ID);
    const {challenge} = await MfaService.startPasskeySetup({id: forUser, email: 'user@example.com'});
    const recoveryCodes = await MfaService.confirmPasskeySetup(forUser, passkey.create({challenge, origin}), name);
    return {passkey, recoveryCodes};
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
      await expect(MfaService.startTotpSetup(userId, 'user@example.com')).rejects.toThrow(
        'already have an authenticator app',
      );
    });
  });

  describe('verifySecondFactor', () => {
    it('accepts the next authenticator code but never the same one twice', async () => {
      const {secret} = await enable();
      const code = appCode(secret, 1);

      expect(await MfaService.verifySecondFactor(userId, {code}, 'login')).toEqual({ok: true, method: 'totp'});
      expect(await MfaService.verifySecondFactor(userId, {code}, 'login')).toEqual({ok: false});
    });

    it('rejects the code already used to confirm setup', async () => {
      const {secret} = await MfaService.startTotpSetup(userId, 'user@example.com');
      const code = appCode(secret);
      await MfaService.confirmTotpSetup(userId, code);

      expect(await MfaService.verifySecondFactor(userId, {code}, 'login')).toEqual({ok: false});
    });

    it('accepts each recovery code exactly once', async () => {
      const {recoveryCodes} = await enable();
      const code = recoveryCodes[0]!.toUpperCase();

      expect(await MfaService.verifySecondFactor(userId, {code}, 'login')).toEqual({ok: true, method: 'recovery'});
      expect(await MfaService.verifySecondFactor(userId, {code}, 'login')).toEqual({ok: false});
      expect((await MfaService.status(userId)).recoveryCodesRemaining).toBe(9);
    });

    it('does not accept another user’s recovery code', async () => {
      const {recoveryCodes} = await enable();
      const other = await factories.createUser();

      expect(await MfaService.verifySecondFactor(other.id, {code: recoveryCodes[0]!}, 'login')).toEqual({ok: false});
    });

    it('locks the user out after too many wrong answers, even for a right one', async () => {
      const {secret} = await enable();

      for (let i = 0; i < 10; i++) {
        await MfaService.verifySecondFactor(userId, {code: wrongCode(secret)}, 'login');
      }

      await expect(MfaService.verifySecondFactor(userId, {code: appCode(secret, 1)}, 'login')).rejects.toThrow(
        'Too many',
      );
    });

    it('holds the limit when many wrong answers arrive at once', async () => {
      const {secret} = await enable();

      // Fired together, as an attacker would: every one is counted before any is checked.
      const results = await Promise.allSettled(
        Array.from({length: 25}, () => MfaService.verifySecondFactor(userId, {code: wrongCode(secret)}, 'login')),
      );

      expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(10);
      expect(results.filter(r => r.status === 'rejected')).toHaveLength(15);
    });

    it('clears the count after a right answer', async () => {
      const {secret} = await enable();

      for (let i = 0; i < 9; i++) {
        await MfaService.verifySecondFactor(userId, {code: wrongCode(secret)}, 'login');
      }
      expect(await MfaService.verifySecondFactor(userId, {code: appCode(secret, 1)}, 'login')).toEqual({
        ok: true,
        method: 'totp',
      });

      // A fresh allowance: these are checked, not refused.
      for (let i = 0; i < 5; i++) {
        expect(await MfaService.verifySecondFactor(userId, {code: wrongCode(secret)}, 'login')).toEqual({ok: false});
      }
    });
  });

  describe('login challenges', () => {
    it('signs in with a right code and cannot be reused', async () => {
      const {secret} = await enable();
      const challenge = await MfaService.createChallenge(userId);

      expect(await MfaService.answerChallenge(challenge, {code: appCode(secret, 1)})).toEqual({userId, method: 'totp'});
      await expect(MfaService.answerChallenge(challenge, {code: appCode(secret, 1)})).rejects.toThrow('expired');
    });

    it('allows a retry after a wrong code, then gives up after five', async () => {
      const {secret} = await enable();
      const challenge = await MfaService.createChallenge(userId);

      for (let i = 0; i < 5; i++) {
        expect(await MfaService.answerChallenge(challenge, {code: wrongCode(secret)})).toBeNull();
      }

      await expect(MfaService.answerChallenge(challenge, {code: appCode(secret, 1)})).rejects.toThrow('Log in again');
    });

    it('rejects an unknown challenge', async () => {
      await expect(MfaService.answerChallenge('0'.repeat(64), {code: '123456'})).rejects.toThrow('expired');
    });
  });

  describe('passkeys', () => {
    it('turns 2FA on with recovery codes, and signs in', async () => {
      const {passkey, recoveryCodes} = await addPasskey();
      expect(recoveryCodes).toHaveLength(10);
      expect(await MfaService.methods(userId)).toEqual(['passkey', 'recovery']);

      const login = await MfaService.createChallenge(userId);
      const {challenge, allowCredentials} = await MfaService.challengePasskeyOptions(login);
      expect(allowCredentials?.map(c => c.id)).toEqual([passkey.id]);

      const answer = {passkey: passkey.get({challenge, origin})};
      expect(await MfaService.answerChallenge(login, answer)).toEqual({userId, method: 'passkey'});
    });

    it('stays off when setup is not finished', async () => {
      await MfaService.startPasskeySetup({id: userId, email: 'user@example.com'});
      expect(await MfaService.isEnabled(userId)).toBe(false);
    });

    it('keeps the saved recovery codes when a second factor is added, in either order', async () => {
      const {secret, recoveryCodes} = await enable();
      expect((await addPasskey()).recoveryCodes).toBeNull();
      expect(await MfaService.verifySecondFactor(userId, {code: recoveryCodes[0]!}, 'login')).toMatchObject({ok: true});
      expect(await MfaService.verifySecondFactor(userId, {code: appCode(secret, 1)}, 'login')).toMatchObject({
        ok: true,
      });

      userId = (await factories.createUser()).id;
      const first = await addPasskey();
      const app = await MfaService.startTotpSetup(userId, 'user@example.com');
      expect(await MfaService.confirmTotpSetup(userId, appCode(app.secret))).toBeNull();
      expect(await MfaService.verifySecondFactor(userId, {code: first.recoveryCodes![0]!}, 'login')).toMatchObject({
        ok: true,
      });
    });

    it('issues one set of recovery codes when two passkeys are confirmed at once', async () => {
      const results = await Promise.all([addPasskey('One'), addPasskey('Two')]);

      expect(results.filter(r => r.recoveryCodes !== null)).toHaveLength(1);
      expect(await prisma.mfaRecoveryCode.count({where: {userId}})).toBe(10);
    });

    it('refuses an answer sent twice', async () => {
      const {passkey} = await addPasskey();
      const {challenge} = await PasskeyService.authenticationOptions(userId, 'login');
      const answer = {passkey: passkey.get({challenge, origin})};

      expect(await MfaService.verifySecondFactor(userId, answer, 'login')).toMatchObject({ok: true});
      expect(await MfaService.verifySecondFactor(userId, answer, 'login')).toEqual({ok: false});
    });

    it('refuses an answer given for something else', async () => {
      const {passkey} = await addPasskey();
      const {challenge} = await PasskeyService.authenticationOptions(userId, 'step-up');

      const answer = {passkey: passkey.get({challenge, origin})};
      expect(await MfaService.verifySecondFactor(userId, answer, 'confirm')).toEqual({ok: false});
    });

    it('refuses an unknown challenge, another website and another domain', async () => {
      const {passkey} = await addPasskey();
      const ask = async () => (await PasskeyService.authenticationOptions(userId, 'login')).challenge;
      const verify = (response: ReturnType<SoftwarePasskey['get']>) =>
        MfaService.verifySecondFactor(userId, {passkey: response}, 'login');

      expect(await verify(passkey.get({challenge: 'AAAA', origin}))).toEqual({ok: false});
      expect(await verify(passkey.get({challenge: await ask(), origin: 'https://plunk.example'}))).toEqual({ok: false});

      const elsewhere = new SoftwarePasskey('plunk.example');
      const {challenge} = await MfaService.startPasskeySetup({id: userId, email: 'user@example.com'});
      await expect(
        MfaService.confirmPasskeySetup(userId, elsewhere.create({challenge, origin}), 'Elsewhere'),
      ).rejects.toThrow('couldn’t be added');
    });

    it('refuses someone else’s passkey, even for a challenge of theirs', async () => {
      await addPasskey();
      const other = await factories.createUser();
      const {passkey} = await addPasskey('Theirs', other.id);
      const mine = await PasskeyService.authenticationOptions(userId, 'login');
      const theirs = await PasskeyService.authenticationOptions(other.id, 'login');

      for (const {challenge} of [mine, theirs]) {
        const answer = {passkey: passkey.get({challenge, origin})};
        expect(await MfaService.verifySecondFactor(userId, answer, 'login')).toEqual({ok: false});
      }
    });

    it('refuses the same passkey twice', async () => {
      const {passkey} = await addPasskey();
      const {challenge, excludeCredentials} = await MfaService.startPasskeySetup({id: userId, email: 'a@example.com'});

      expect(excludeCredentials?.map(c => c.id)).toEqual([passkey.id]);
      await expect(
        MfaService.confirmPasskeySetup(userId, passkey.create({challenge, origin}), 'Again'),
      ).rejects.toThrow('already added');
    });

    it('still works while wrong codes have the codes locked', async () => {
      const {secret} = await enable();
      const {passkey} = await addPasskey();
      for (let i = 0; i < 10; i++) {
        await MfaService.verifySecondFactor(userId, {code: wrongCode(secret)}, 'login');
      }

      const {challenge} = await PasskeyService.authenticationOptions(userId, 'login');
      const answer = {passkey: passkey.get({challenge, origin})};
      expect(await MfaService.verifySecondFactor(userId, answer, 'login')).toMatchObject({ok: true});
    });

    it('renames only the user’s own passkey', async () => {
      await addPasskey();
      const [factor] = (await MfaService.status(userId)).factors;
      const other = await factories.createUser();

      await expect(MfaService.renamePasskey(other.id, factor!.id, 'Mine now')).rejects.toThrow();
      await MfaService.renamePasskey(userId, factor!.id, 'Work laptop');
      expect((await MfaService.status(userId)).factors[0]?.name).toBe('Work laptop');
    });
  });

  describe('removing a factor', () => {
    it('keeps 2FA on until the last one, then turns it off', async () => {
      const {passkey} = await addPasskey();
      await addPasskey('YubiKey');
      const [first, second] = (await MfaService.status(userId)).factors;

      expect(await MfaService.removeFactor(userId, first!.id)).toBe('passkey-removed');
      expect(await prisma.mfaRecoveryCode.count({where: {userId}})).toBe(10);

      const {challenge} = await PasskeyService.authenticationOptions(userId, 'login');
      const answer = {passkey: passkey.get({challenge, origin})};
      expect(await MfaService.verifySecondFactor(userId, answer, 'login')).toEqual({ok: false});

      expect(await MfaService.removeFactor(userId, second!.id)).toBe('disabled');
      expect(await MfaService.isEnabled(userId)).toBe(false);
      expect(await prisma.mfaRecoveryCode.count({where: {userId}})).toBe(0);
    });

    it('refuses another user’s factor', async () => {
      await addPasskey();
      const [factor] = (await MfaService.status(userId)).factors;
      const other = await factories.createUser();

      await expect(MfaService.removeFactor(other.id, factor!.id)).rejects.toThrow();
      expect(await MfaService.isEnabled(userId)).toBe(true);
    });
  });

  describe('adding a factor', () => {
    const user = () => prisma.user.findUniqueOrThrow({where: {id: userId}}).then(u => ({...u, password: u.password!}));

    beforeEach(async () => {
      await prisma.user.update({
        where: {id: userId},
        data: {password: await UserService.hashPassword('correct horse')},
      });
    });

    it('needs only the password for the first one', async () => {
      await expect(MfaService.confirmAddingFactor(await user(), 'wrong', {})).rejects.toThrow('password is incorrect');
      await expect(MfaService.confirmAddingFactor(await user(), 'correct horse', {})).resolves.toBeUndefined();
    });

    it('needs an existing factor after that', async () => {
      const {secret} = await enable();

      await expect(MfaService.confirmAddingFactor(await user(), 'correct horse', {})).rejects.toThrow('didn’t work');
      await expect(
        MfaService.confirmAddingFactor(await user(), 'correct horse', {code: appCode(secret, 1)}),
      ).resolves.toBeUndefined();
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
