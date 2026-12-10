import {createHash} from 'node:crypto';
import {describe, expect, it} from 'vitest';

import {API_KEY_PATTERN, generateApiKey, hashApiKey, lastFour, parseApiKey} from '../api-keys.js';

describe('generateApiKey', () => {
  it('produces fixed-length sk_plunk_ keys that pass their own checksum', () => {
    for (let i = 0; i < 200; i++) {
      const key = generateApiKey();
      expect(key).toMatch(API_KEY_PATTERN);
      expect(key).toHaveLength('sk_plunk_'.length + 49);
      expect(parseApiKey(key)).toEqual({format: 'V1'});
    }
  });

  it('does not repeat', () => {
    const keys = new Set(Array.from({length: 500}, () => generateApiKey()));
    expect(keys.size).toBe(500);
  });
});

describe('parseApiKey', () => {
  it('rejects a V1 key with one character changed', () => {
    const key = generateApiKey();
    const i = 'sk_plunk_'.length + 10;
    const swapped = key[i] === 'a' ? 'b' : 'a';
    const tampered = key.slice(0, i) + swapped + key.slice(i + 1);
    expect(parseApiKey(tampered)).toEqual({format: 'INVALID'});
  });

  it('rejects a V1 key with a wrong length or characters', () => {
    const key = generateApiKey();
    expect(parseApiKey(key.slice(0, -1))).toEqual({format: 'INVALID'});
    expect(parseApiKey(key + 'a')).toEqual({format: 'INVALID'});
    expect(parseApiKey(key.slice(0, -1) + '-')).toEqual({format: 'INVALID'});
  });

  it('treats any other sk_ key as legacy without a checksum', () => {
    expect(parseApiKey(`sk_${'ab'.repeat(32)}`)).toEqual({format: 'LEGACY'});
    expect(parseApiKey('sk_abc123')).toEqual({format: 'LEGACY'});
  });

  it('rejects public keys and junk', () => {
    expect(parseApiKey('pk_abc')).toEqual({format: 'INVALID'});
    expect(parseApiKey('sk_')).toEqual({format: 'INVALID'});
    expect(parseApiKey('')).toEqual({format: 'INVALID'});
  });
});

describe('hashApiKey', () => {
  it('is the hex sha256 of the UTF-8 key, matching the SQL backfill', () => {
    const key = 'sk_0123abcd';
    expect(hashApiKey(key)).toBe(createHash('sha256').update(key).digest('hex'));
    expect(hashApiKey(key)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('lastFour', () => {
  it('returns the final four characters', () => {
    expect(lastFour('sk_plunk_abcdWXYZ')).toBe('WXYZ');
  });
});
