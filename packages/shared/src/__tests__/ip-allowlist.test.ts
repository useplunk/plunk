import {describe, expect, it} from 'vitest';

import {isIpAllowed, isValidCidr, normalizeCidr, normalizeIp, parseCidr} from '../ip-allowlist.js';

describe('normalizeIp', () => {
  it('keeps IPv4 addresses as they are', () => {
    expect(normalizeIp('203.0.113.7')).toEqual({address: '203.0.113.7', family: 4});
  });

  it('reduces dotted IPv4-mapped IPv6 addresses to IPv4', () => {
    expect(normalizeIp('::ffff:203.0.113.7')).toEqual({address: '203.0.113.7', family: 4});
  });

  it('strips brackets and a zone suffix', () => {
    expect(normalizeIp('[fe80::1%eth0]')).toEqual({address: 'fe80::1', family: 6});
  });

  it('canonicalises IPv6', () => {
    expect(normalizeIp('2001:0DB8:0:0:0:0:0:1')).toEqual({address: '2001:db8::1', family: 6});
    expect(normalizeIp('2001:db8:0:1:0:0:0:1')).toEqual({address: '2001:db8:0:1::1', family: 6});
    expect(normalizeIp('::')).toEqual({address: '::', family: 6});
    expect(normalizeIp('::1')).toEqual({address: '::1', family: 6});
  });

  it.each([
    '',
    'not-an-ip',
    '999.0.0.1',
    '010.0.0.1',
    '2001:db8::gg',
    '1:2:3:4:5:6:7:8:9',
    '1::2::3',
    '12345::',
    '::ffff:999.1.1.1',
  ])('rejects %s', value => {
    expect(normalizeIp(value)).toBeNull();
  });
});

describe('parseCidr', () => {
  it('turns a bare IPv4 address into a /32', () => {
    expect(parseCidr('203.0.113.7')).toMatchObject({
      address: '203.0.113.7',
      prefix: 32,
      family: 4,
      cidr: '203.0.113.7/32',
    });
  });

  it('turns a bare IPv6 address into a /128', () => {
    expect(parseCidr('2001:db8::1')).toMatchObject({
      address: '2001:db8::1',
      prefix: 128,
      family: 6,
      cidr: '2001:db8::1/128',
    });
  });

  it('keeps an IPv4 range', () => {
    expect(parseCidr('198.51.100.0/24')?.cidr).toBe('198.51.100.0/24');
  });

  it('masks host bits so equivalent ranges normalise to one form', () => {
    expect(normalizeCidr('198.51.100.7/24')).toBe('198.51.100.0/24');
    expect(normalizeCidr('2001:db8:abcd::1/48')).toBe('2001:db8:abcd::/48');
    expect(normalizeCidr('203.0.113.7/32')).toBe('203.0.113.7/32');
    expect(normalizeCidr('2001:db8::1/128')).toBe('2001:db8::1/128');
  });

  it('rewrites an IPv4-mapped IPv6 range as IPv4', () => {
    expect(parseCidr('::ffff:192.0.2.0/120')?.cidr).toBe('192.0.2.0/24');
  });

  it.each([
    '192.0.2.0/33',
    '192.0.2.0/-1',
    '192.0.2.0/abc',
    '192.0.2.0/24/8',
    '2001:db8::/129',
    '::ffff:192.0.2.0/90',
    '192.0.2',
    'not-a-range',
    '',
  ])('rejects %s', value => {
    expect(parseCidr(value)).toBeNull();
    expect(isValidCidr(value)).toBe(false);
  });

  it('normalises what it stores', () => {
    expect(normalizeCidr('  2001:0DB8::/32  ')).toBe('2001:db8::/32');
    expect(normalizeCidr('203.0.113.4')).toBe('203.0.113.4/32');
  });
});

describe('isIpAllowed', () => {
  it('allows every address when no rules are configured', () => {
    expect(isIpAllowed('203.0.113.7', [])).toBe(true);
    expect(isIpAllowed(undefined, [])).toBe(true);
  });

  it('matches inside an IPv4 range and rejects outside it', () => {
    expect(isIpAllowed('203.0.113.0', ['203.0.113.0/24'])).toBe(true);
    expect(isIpAllowed('203.0.113.255', ['203.0.113.0/24'])).toBe(true);
    expect(isIpAllowed('203.0.114.1', ['203.0.113.0/24'])).toBe(false);
  });

  it('matches a single address', () => {
    expect(isIpAllowed('203.0.113.7', ['203.0.113.7'])).toBe(true);
    expect(isIpAllowed('203.0.113.8', ['203.0.113.7'])).toBe(false);
  });

  it('matches inside an IPv6 range', () => {
    expect(isIpAllowed('2001:db8:abcd::1', ['2001:db8::/32'])).toBe(true);
    expect(isIpAllowed('2001:db9::1', ['2001:db8::/32'])).toBe(false);
  });

  it('treats an IPv4-mapped client as IPv4', () => {
    expect(isIpAllowed('::ffff:203.0.113.7', ['203.0.113.0/24'])).toBe(true);
  });

  it('does not let an IPv4 rule match an IPv6 client', () => {
    expect(isIpAllowed('2001:db8::1', ['0.0.0.0/0'])).toBe(false);
  });

  it('does not let an IPv6 rule match an IPv4 client', () => {
    expect(isIpAllowed('198.51.100.7', ['::/0'])).toBe(false);
  });

  it('allows IPv4 when the range covers the whole family', () => {
    expect(isIpAllowed('198.51.100.7', ['0.0.0.0/0'])).toBe(true);
    expect(isIpAllowed('2001:db8::1', ['::/0'])).toBe(true);
  });

  it('matches the full 128 bits of an IPv6 host route', () => {
    expect(isIpAllowed('2001:db8::1', ['2001:db8::1/128'])).toBe(true);
    expect(isIpAllowed('2001:db8::2', ['2001:db8::1/128'])).toBe(false);
  });

  it('fails closed for a client it cannot parse', () => {
    expect(isIpAllowed('not-an-ip', ['203.0.113.0/24'])).toBe(false);
    expect(isIpAllowed(undefined, ['203.0.113.0/24'])).toBe(false);
  });

  it('ignores invalid stored rules rather than opening the list', () => {
    expect(isIpAllowed('203.0.113.7', ['nonsense'])).toBe(false);
    expect(isIpAllowed('203.0.113.7', ['nonsense', '203.0.113.0/24'])).toBe(true);
  });
});
