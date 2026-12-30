import type {PasskeyResponse} from '@plunk/shared';
import {
  browserSupportsWebAuthn,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';

export type PasskeyCreationOptions = PublicKeyCredentialCreationOptionsJSON;
export type PasskeyRequestOptions = PublicKeyCredentialRequestOptionsJSON;

/** The browser's passkey prompt was closed or timed out. Nothing failed, so it isn't shown as an error. */
export class PasskeyCancelled extends Error {}

/** False in browsers without passkeys, and on a page served over plain HTTP. */
export const supportsPasskeys = () => browserSupportsWebAuthn();

/** Runs a browser prompt. Its own errors are written for developers, so they are reworded here. */
async function prompt(run: () => Promise<unknown>, failedText: string): Promise<PasskeyResponse> {
  try {
    return (await run()) as PasskeyResponse;
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    // Browsers report "closed", "timed out" and "no passkey here" as one error, on purpose
    if (name === 'NotAllowedError' || name === 'AbortError') throw new PasskeyCancelled();
    if (name === 'InvalidStateError') throw new Error('This device already has a passkey for your account.');
    throw new Error(failedText);
  }
}

/** Asks for one of the user's passkeys. */
export function askForPasskey(optionsJSON: PasskeyRequestOptions): Promise<PasskeyResponse> {
  return prompt(() => startAuthentication({optionsJSON}), 'Your browser couldn’t use a passkey. Use another method.');
}

/** Has the browser make a new passkey. */
export function createPasskey(optionsJSON: PasskeyCreationOptions): Promise<PasskeyResponse> {
  return prompt(() => startRegistration({optionsJSON}), 'Your browser couldn’t create a passkey. Try another device.');
}

const DEVICE_NAMES: [RegExp, string][] = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android phone'],
  [/Macintosh/, 'Mac'],
  [/Windows/, 'Windows PC'],
  [/CrOS/, 'Chromebook'],
  [/Linux/, 'Linux PC'],
];

/** A first guess at what to call a passkey made in this browser. */
export function deviceName(): string {
  return DEVICE_NAMES.find(([pattern]) => pattern.test(navigator.userAgent))?.[1] ?? 'My device';
}
