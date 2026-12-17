import {createHash, randomBytes} from 'node:crypto';
import {crc32} from 'node:zlib';

/**
 * Secret API keys: `sk_plunk_` + 43 base62 characters of entropy + 6 base62 characters of CRC32.
 *
 * Server-only (uses node:crypto), so it is exported as `@plunk/shared/api-keys` and not from the
 * package root, which the dashboard bundles. Constants and zod schemas the dashboard needs live in
 * `schemas/`.
 */

export const API_KEY_PREFIX = 'sk_plunk_';
const ENTROPY_LENGTH = 43;
const CHECKSUM_LENGTH = 6;
const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** Exact shape of a V1 key, usable as a secret-scanning regex. */
export const API_KEY_PATTERN = /^sk_plunk_[0-9A-Za-z]{49}$/;

export type ParsedApiKey = {format: 'V1'} | {format: 'LEGACY'} | {format: 'INVALID'};

function toBase62(bytes: Buffer, length: number): string {
  let value = BigInt('0x' + (bytes.length ? bytes.toString('hex') : '0'));
  let out = '';
  while (value > 0n) {
    out = BASE62[Number(value % 62n)] + out;
    value /= 62n;
  }
  return out.padStart(length, '0');
}

function checksum(entropy: string): string {
  const crc = crc32(Buffer.from(entropy, 'utf8'));
  const buf = Buffer.alloc(4);
  buf.writeUInt32BE(crc >>> 0);
  return toBase62(buf, CHECKSUM_LENGTH);
}

/** A project's public key, used by the browser tracking snippet. Same shape as ever: `pk_` + hex. */
export function generatePublicKey(): string {
  return `pk_${randomBytes(32).toString('hex')}`;
}

export function generateApiKey(): string {
  const entropy = toBase62(randomBytes(32), ENTROPY_LENGTH);
  return `${API_KEY_PREFIX}${entropy}${checksum(entropy)}`;
}

/**
 * Classifies a bearer token without touching storage. Anything starting with `sk_` that is not a
 * `sk_plunk_` key is LEGACY: keys generated before this format were `sk_` + hex, but nothing ever
 * enforced the length, so the legacy check is the prefix alone. A `sk_plunk_` key with a bad
 * shape or checksum is INVALID and is rejected without a database lookup.
 */
export function parseApiKey(key: string): ParsedApiKey {
  if (key.startsWith(API_KEY_PREFIX)) {
    if (!API_KEY_PATTERN.test(key)) {
      return {format: 'INVALID'};
    }
    const body = key.slice(API_KEY_PREFIX.length);
    const entropy = body.slice(0, ENTROPY_LENGTH);
    const sum = body.slice(ENTROPY_LENGTH);
    return sum === checksum(entropy) ? {format: 'V1'} : {format: 'INVALID'};
  }
  if (key.startsWith('sk_') && key.length > 3) {
    return {format: 'LEGACY'};
  }
  return {format: 'INVALID'};
}

/** sha256 of the full key in hex. Must match the SQL backfill: encode(sha256(convert_to(key, 'UTF8')), 'hex'). */
export function hashApiKey(key: string): string {
  return createHash('sha256').update(key, 'utf8').digest('hex');
}

export function lastFour(key: string): string {
  return key.slice(-4);
}
