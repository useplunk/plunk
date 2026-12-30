import type {MfaFactor} from '@plunk/db';
import type {PasskeyResponse} from '@plunk/shared';
import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import signale from 'signale';

import {DASHBOARD_URI, PASSKEY_RP_ID, PASSKEYS_AVAILABLE} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {redis} from '../database/redis.js';
import {BadRequest, ConflictError} from '../exceptions/index.js';

import {Keys} from './keys.js';

const RP_NAME = 'Plunk';
const ORIGIN = new URL(DASHBOARD_URI).origin;

const CHALLENGE_TTL_SECONDS = 300;
/** Closes a forgotten browser prompt before its challenge expires. */
const PROMPT_TIMEOUT_MS = 120_000;

/**
 * The password already proves something the user knows, so having the device is enough: a security
 * key needs a touch and no PIN. Macs, PCs and phones ask for a fingerprint, face or PIN regardless.
 */
const USER_VERIFICATION = 'discouraged';

/**
 * ES256, RS256 and EdDSA, which every authenticator has at least one of. Listed here because the
 * library would also offer post-quantum keys, which Node can only check through an experimental API.
 */
const ALGORITHMS = [-7, -257, -8];

/** What a passkey prompt is for. An answer given for one is never accepted for another. */
export type PasskeyPurpose = 'register' | 'login' | 'step-up' | 'confirm';

type PasskeyFactor = MfaFactor & {credentialId: string; publicKey: Uint8Array};

const isPasskey = (factor: MfaFactor): factor is PasskeyFactor =>
  factor.type === 'PASSKEY' && factor.credentialId !== null && factor.publicKey !== null;

/**
 * The WebAuthn half of two-factor authentication: making passkeys and checking their answers. Who
 * has to confirm, and what a factor turns on or off, is up to MfaService.
 */
export class PasskeyService {
  /** What the browser needs to make a new passkey. Nothing is stored until `register`. */
  public static async registrationOptions(user: {
    id: string;
    email: string;
  }): Promise<PublicKeyCredentialCreationOptionsJSON> {
    if (!PASSKEYS_AVAILABLE) {
      throw new BadRequest('Passkeys need HTTPS and a domain name. Contact your administrator.');
    }

    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: PASSKEY_RP_ID,
      // A random id rather than the email: security keys can show it without a PIN
      userID: new TextEncoder().encode(user.id),
      userName: user.email,
      userDisplayName: user.email,
      timeout: PROMPT_TIMEOUT_MS,
      supportedAlgorithmIDs: ALGORITHMS,
      // The browser then says "already registered" instead of adding the same device twice
      excludeCredentials: await this.credentials(user.id),
      authenticatorSelection: {
        // Security keys hold few discoverable passkeys, and a second factor doesn't need one
        residentKey: 'discouraged',
        userVerification: USER_VERIFICATION,
      },
    });

    await this.remember(options.challenge, user.id, 'register');
    return options;
  }

  /**
   * Check a new passkey.
   * @returns The columns to store, or null when the answer doesn't hold up
   */
  public static async register(userId: string, response: PasskeyResponse) {
    const result = await this.attempt(() =>
      verifyRegistrationResponse({
        // The library checks every field it reads
        response: response as unknown as RegistrationResponseJSON,
        expectedChallenge: challenge => this.consume(challenge, userId, 'register'),
        expectedOrigin: ORIGIN,
        expectedRPID: PASSKEY_RP_ID,
        requireUserVerification: false,
        supportedAlgorithmIDs: ALGORITHMS,
      }),
    );

    if (!result?.verified) {
      return null;
    }

    const {credential} = result.registrationInfo;

    if (await prisma.mfaFactor.findUnique({where: {credentialId: credential.id}, select: {id: true}})) {
      throw new ConflictError('That passkey is already added');
    }

    return {
      credentialId: credential.id,
      publicKey: credential.publicKey,
      counter: BigInt(credential.counter),
      transports: credential.transports ?? [],
    };
  }

  /** What the browser needs to ask for one of the user's passkeys. */
  public static async authenticationOptions(
    userId: string,
    purpose: Exclude<PasskeyPurpose, 'register'>,
  ): Promise<PublicKeyCredentialRequestOptionsJSON> {
    const allowCredentials = await this.credentials(userId);

    // Without this the browser would offer any passkey it has for the domain
    if (allowCredentials.length === 0) {
      throw new BadRequest('You don’t have a passkey on your account');
    }

    const options = await generateAuthenticationOptions({
      rpID: PASSKEY_RP_ID,
      timeout: PROMPT_TIMEOUT_MS,
      allowCredentials,
      userVerification: USER_VERIFICATION,
    });

    await this.remember(options.challenge, userId, purpose);
    return options;
  }

  /** Check an answer against this user's passkeys. */
  public static async verify(
    userId: string,
    response: PasskeyResponse,
    purpose: Exclude<PasskeyPurpose, 'register'>,
  ): Promise<boolean> {
    const factor = await prisma.mfaFactor.findFirst({
      where: {credentialId: response.id, userId, type: 'PASSKEY', verifiedAt: {not: null}},
    });

    if (!factor || !isPasskey(factor)) {
      return false;
    }

    const result = await this.attempt(() =>
      verifyAuthenticationResponse({
        response: response as unknown as AuthenticationResponseJSON,
        expectedChallenge: challenge => this.consume(challenge, userId, purpose),
        expectedOrigin: ORIGIN,
        expectedRPID: PASSKEY_RP_ID,
        credential: {
          id: factor.credentialId,
          publicKey: new Uint8Array(factor.publicKey),
          counter: Number(factor.counter ?? 0),
        },
        requireUserVerification: false,
      }),
    );

    if (!result?.verified) {
      return false;
    }

    // updateMany: a passkey removed in the meantime must not count
    const {count} = await prisma.mfaFactor.updateMany({
      where: {id: factor.id},
      data: {counter: BigInt(result.authenticationInfo.newCounter), lastUsedAt: new Date()},
    });

    return count === 1;
  }

  private static async credentials(userId: string) {
    const factors = await prisma.mfaFactor.findMany({where: {userId, type: 'PASSKEY', verifiedAt: {not: null}}});
    return factors.filter(isPasskey).map(factor => ({id: factor.credentialId, transports: factor.transports}));
  }

  private static async remember(challenge: string, userId: string, purpose: PasskeyPurpose): Promise<void> {
    await redis.set(Keys.User.passkeyChallenge(challenge), `${purpose}:${userId}`, 'EX', CHALLENGE_TTL_SECONDS);
  }

  /** Use up a challenge. Read and deleted in one command, so an answer cannot be sent twice. */
  private static async consume(challenge: string, userId: string, purpose: PasskeyPurpose): Promise<boolean> {
    return (await redis.getdel(Keys.User.passkeyChallenge(challenge))) === `${purpose}:${userId}`;
  }

  /** The library throws on a wrong challenge, origin, domain or signature: all of them a wrong answer. */
  private static async attempt<T>(verify: () => Promise<T>): Promise<T | null> {
    try {
      return await verify();
    } catch (error) {
      signale.warn('[MFA] Refused a passkey:', error instanceof Error ? error.message : error);
      return null;
    }
  }
}
