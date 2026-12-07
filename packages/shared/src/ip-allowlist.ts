export type IpFamily = 4 | 6;

export interface ParsedIp {
  address: string;
  family: IpFamily;
}

export interface ParsedCidr extends ParsedIp {
  cidr: string;
  prefix: number;
}

interface ParsedIpValue extends ParsedIp {
  bits: 32 | 128;
  value: bigint;
}

/** Matches the dotted-quad form of an IPv4-mapped IPv6 address, e.g. `::ffff:192.0.2.10`. */
const IPV4_MAPPED = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;
const IPV4_OCTET = /^(0|[1-9]\d{0,2})$/;
const IPV6_GROUP = /^[0-9a-f]{1,4}$/i;

/**
 * Parse an IP address as it appears in a socket or an X-Forwarded-For header.
 *
 * Accepts IPv4, IPv6, bracketed IPv6, a zone suffix (`fe80::1%eth0`) and the
 * dotted IPv4-mapped IPv6 form. Mapped addresses are reduced to plain IPv4 so
 * they match IPv4 rules, which is what a dual-stack listener normally reports.
 */
export function normalizeIp(input: string | null | undefined): ParsedIp | null {
  const parsed = parseIpValue(input);

  return parsed ? {address: parsed.address, family: parsed.family} : null;
}

/**
 * Parse an IPv4/IPv6 address or CIDR range. A bare address becomes a /32 or
 * /128. IPv4-mapped IPv6 ranges are rewritten as their IPv4 equivalent.
 */
export function parseCidr(input: string): ParsedCidr | null {
  const value = input.trim();
  const slash = value.lastIndexOf('/');

  if (slash !== -1 && value.slice(0, slash).includes('/')) {
    return null;
  }

  let address = slash === -1 ? value : value.slice(0, slash);
  const prefixPart = slash === -1 ? null : value.slice(slash + 1);

  if (prefixPart !== null && !/^\d{1,3}$/.test(prefixPart)) {
    return null;
  }

  // An IPv6 prefix describes all 128 bits, while the same IPv4-mapped range
  // only describes the low 32. Drop the leading 96 bits when we unwrap one.
  let prefixOffset = 0;
  const mapped = IPV4_MAPPED.exec(address);
  if (mapped) {
    address = mapped[1]!;
    prefixOffset = 96;
  }

  const ip = parseIpValue(address);
  if (!ip) {
    return null;
  }

  const maxPrefix = ip.bits;
  const prefix = (prefixPart === null ? maxPrefix + prefixOffset : Number(prefixPart)) - prefixOffset;

  if (prefix < 0 || prefix > maxPrefix) {
    return null;
  }

  // Zero the host bits so "203.0.113.7/24" and "203.0.113.0/24" are the same
  // stored range; the unique index then also blocks adding both.
  const hostBits = BigInt(ip.bits - prefix);
  const network = hostBits === 0n ? ip.value : (ip.value >> hostBits) << hostBits;
  const canonical = ip.family === 4 ? formatIpv4(network) : formatIpv6(network);

  return {
    address: canonical,
    family: ip.family,
    cidr: `${canonical}/${prefix}`,
    prefix,
  };
}

export function isValidCidr(input: string): boolean {
  return parseCidr(input) !== null;
}

/** The canonical form stored in the database, or null when the range is invalid. */
export function normalizeCidr(input: string): string | null {
  return parseCidr(input)?.cidr ?? null;
}

/**
 * Whether a client IP matches any rule. An empty rule set allows everything;
 * that keeps projects that never configured the feature working unchanged.
 *
 * Invalid stored rules are ignored: one bad row must not open the allowlist.
 * A rule set made entirely of invalid rows matches nothing, which fails closed.
 */
export function isIpAllowed(clientIp: string | null | undefined, cidrs: readonly string[]): boolean {
  if (cidrs.length === 0) {
    return true;
  }

  const client = parseIpValue(clientIp);
  if (!client) {
    return false;
  }

  for (const cidr of cidrs) {
    const rule = parseCidrValue(cidr);

    // An IPv4 rule can never match an IPv6 client, or the reverse.
    if (!rule || rule.family !== client.family) {
      continue;
    }

    const shift = BigInt(rule.bits - rule.prefix);
    if (client.value >> shift === rule.value >> shift) {
      return true;
    }
  }

  return false;
}

function parseIpValue(input: string | null | undefined): ParsedIpValue | null {
  if (!input) {
    return null;
  }

  let address = input.trim();

  if (address.startsWith('[') && address.endsWith(']')) {
    address = address.slice(1, -1);
  }

  const zone = address.indexOf('%');
  if (zone !== -1) {
    address = address.slice(0, zone);
  }

  const mapped = IPV4_MAPPED.exec(address);
  if (mapped) {
    address = mapped[1]!;
  }

  if (address.includes(':')) {
    const value = parseIpv6(address);

    if (value === null) {
      return null;
    }

    return {address: formatIpv6(value), family: 6, bits: 128, value};
  }

  const value = parseIpv4(address);

  if (value === null) {
    return null;
  }

  return {address, family: 4, bits: 32, value};
}

function parseCidrValue(input: string): (ParsedCidr & {bits: 32 | 128; value: bigint}) | null {
  const parsed = parseCidr(input);

  if (!parsed) {
    return null;
  }

  const ip = parseIpValue(parsed.address);

  if (!ip) {
    return null;
  }

  return {...parsed, bits: ip.bits, value: ip.value};
}

function parseIpv4(address: string): bigint | null {
  const parts = address.split('.');

  if (parts.length !== 4) {
    return null;
  }

  let value = 0n;

  for (const part of parts) {
    if (!IPV4_OCTET.test(part)) {
      return null;
    }

    const octet = Number(part);

    if (octet > 255) {
      return null;
    }

    value = (value << 8n) | BigInt(octet);
  }

  return value;
}

/** Parse an IPv6 address into its 128-bit value, supporting `::` compression. */
function parseIpv6(address: string): bigint | null {
  const compressed = address.indexOf('::');

  if (compressed !== -1 && address.indexOf('::', compressed + 2) !== -1) {
    return null;
  }

  let head: string[];
  let tail: string[];

  if (compressed === -1) {
    head = address.split(':');
    tail = [];
  } else {
    const before = address.slice(0, compressed);
    const after = address.slice(compressed + 2);

    head = before === '' ? [] : before.split(':');
    tail = after === '' ? [] : after.split(':');
  }

  const headGroups = parseIpv6Groups(head, tail.length === 0);
  const tailGroups = parseIpv6Groups(tail, true);

  if (!headGroups || !tailGroups) {
    return null;
  }

  const total = headGroups.length + tailGroups.length;

  // Without `::` the address must fill all eight groups. With it, at least one
  // group must be omitted, otherwise `::` is ambiguous and RFC 4291 rejects it.
  if (compressed === -1 ? total !== 8 : total >= 8) {
    return null;
  }

  const missing = 8 - total;
  let value = foldGroups(headGroups);

  value <<= BigInt((missing + tailGroups.length) * 16);
  value |= foldGroups(tailGroups);

  return value;
}

function parseIpv6Groups(parts: string[], ipv4Allowed: boolean): number[] | null {
  const groups: number[] = [];

  for (let index = 0; index < parts.length; index++) {
    const part = parts[index]!;

    if (part === '') {
      return null;
    }

    if (part.includes('.')) {
      if (!ipv4Allowed || index !== parts.length - 1) {
        return null;
      }

      const value = parseIpv4(part);

      if (value === null) {
        return null;
      }

      groups.push(Number(value >> 16n), Number(value & 0xffffn));
      continue;
    }

    if (!IPV6_GROUP.test(part)) {
      return null;
    }

    groups.push(parseInt(part, 16));
  }

  return groups;
}

function foldGroups(groups: readonly number[]): bigint {
  let value = 0n;

  for (const group of groups) {
    value = (value << 16n) | BigInt(group);
  }

  return value;
}

/** Dotted-quad formatting for a masked 32-bit value. */
function formatIpv4(value: bigint): string {
  return [24n, 16n, 8n, 0n].map(shift => Number((value >> shift) & 0xffn)).join('.');
}

/** RFC 5952 formatting: lowercase, no leading zeros, longest zero run compressed. */
function formatIpv6(value: bigint): string {
  const groups: number[] = [];

  for (let index = 7; index >= 0; index--) {
    groups.push(Number((value >> BigInt(index * 16)) & 0xffffn));
  }

  let bestStart = -1;
  let bestLength = 0;
  let runStart = -1;

  for (let index = 0; index < groups.length; index++) {
    if (groups[index] === 0) {
      if (runStart === -1) {
        runStart = index;
      }

      const runLength = index - runStart + 1;

      if (runLength > bestLength) {
        bestLength = runLength;
        bestStart = runStart;
      }
    } else {
      runStart = -1;
    }
  }

  const hex = groups.map(group => group.toString(16));

  if (bestLength < 2) {
    return hex.join(':');
  }

  return `${hex.slice(0, bestStart).join(':')}::${hex.slice(bestStart + bestLength).join(':')}`;
}
