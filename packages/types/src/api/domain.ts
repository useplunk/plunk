/** One SES-side check: `off` means it was never configured for this identity. */
export type DomainCheckStatus = 'pass' | 'pending' | 'fail' | 'off';

export type DmarcPolicy = 'none' | 'quarantine' | 'reject';

export interface DomainDmarc {
  /** `unknown` when the DNS lookup failed, so a missing record is not claimed. */
  status: 'found' | 'missing' | 'unknown';
  policy?: DmarcPolicy;
  /** The record was found on the root domain, which a subdomain inherits. */
  inheritedFrom?: string;
}

/** How mail from one domain authenticates, as SES and public DNS see it right now. */
export interface DomainAuthentication {
  /** DKIM signing: the CNAME records SES checks. */
  dkim: DomainCheckStatus;
  /** Custom MAIL FROM (return path): its MX and SPF records, which make SPF align with the domain. */
  mailFrom: DomainCheckStatus;
  dmarc: DomainDmarc;
}

/** Keyed by domain id. */
export type DomainAuthenticationResponse = Record<string, DomainAuthentication>;

/** Where a domain's DNS is managed. */
export interface DnsProvider {
  name: string;
  /** The page in its console that lists the domains. */
  url: string;
}

/**
 * - `different`: the name exists with another value, in `found`
 * - `misplaced`: the right value is under another name, in `found`
 * - `proxied`: Cloudflare's proxy hides the record
 * - `unknown`: DNS didn't answer, so a missing record is not claimed
 */
export type DnsRecordStatus = 'found' | 'missing' | 'different' | 'misplaced' | 'proxied' | 'unknown';

export interface DnsRecordCheck {
  key: string;
  status: DnsRecordStatus;
  found?: string;
}

/** GET /domains/:id/dns */
export interface DomainDnsResponse {
  /** Null when the nameservers aren't a provider we know, or the lookup failed. */
  provider: DnsProvider | null;
  /** The records that verify the domain and the recommended MAIL FROM ones, by the key of `DnsRecord`. */
  records: DnsRecordCheck[];
  /** Every record that verifies the domain is there: only SES still has to confirm. */
  isReady: boolean;
  verified: boolean;
}

/** GET /domains/:id/verify */
export interface DomainVerificationStatus {
  domain: string;
  tokens: string[];
  status: string;
  verified: boolean;
}
