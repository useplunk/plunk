import {describe, expect, it} from 'vitest';

import {isPasskeyDomain, supportsPasskeys} from '../passkeyDomain';

describe('supportsPasskeys', () => {
  it.each([
    ['https://app.example.com', true],
    ['http://localhost:3000', true],
    ['http://app.localhost', true],
    ['http://app.example.com', false],
    ['https://192.168.1.10', false],
    ['https://[::1]:3000', false],
  ])('%s: %s', (uri, expected) => {
    expect(supportsPasskeys(uri)).toBe(expected);
  });
});

describe('isPasskeyDomain', () => {
  it.each([
    ['app.example.com', 'https://app.example.com', true],
    ['example.com', 'https://app.example.com', true],
    ['localhost', 'http://localhost:3000', true],
    ['other.com', 'https://app.example.com', false],
    ['ample.com', 'https://app.example.com', false],
    ['co.uk', 'https://app.example.co.uk', false],
    ['https://example.com', 'https://app.example.com', false],
  ])('%s for %s: %s', (rpId, uri, expected) => {
    expect(isPasskeyDomain(rpId, uri)).toBe(expected);
  });
});
