import {isIP} from 'node:net';

import {getDomain} from 'tldts';

const isLocalhost = (hostname: string) => hostname === 'localhost' || hostname.endsWith('.localhost');

/** Whether browsers offer passkeys at this address: HTTPS or localhost, and never an IP address. */
export function supportsPasskeys(dashboardUri: string): boolean {
  const {protocol, hostname} = new URL(dashboardUri);
  // An IPv6 hostname is in brackets
  const isIpAddress = isIP(hostname.replace(/^\[|\]$/g, '')) !== 0;

  return !isIpAddress && (protocol === 'https:' || isLocalhost(hostname));
}

/**
 * Whether browsers accept `rpId` for passkeys made at this address: its hostname, or a parent domain
 * someone can own. A public suffix such as "co.uk" is refused, as browsers do.
 */
export function isPasskeyDomain(rpId: string, dashboardUri: string): boolean {
  const {hostname} = new URL(dashboardUri);

  return rpId === hostname || (hostname.endsWith(`.${rpId}`) && getDomain(rpId, {allowPrivateDomains: true}) !== null);
}
