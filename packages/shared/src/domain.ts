/**
 * Canonical form of a domain name: trimmed and lowercased. DNS and AWS SES treat domains
 * case-insensitively, so `Example.com` and `example.com` are one SES identity. Every domain is
 * stored in this form (a CHECK constraint on domains.domain enforces it) and every lookup must
 * normalize its input first, or a mixed-case variant slips past ownership checks while still
 * acting on another project's SES identity.
 */
export const normalizeDomain = (domain: string): string => domain.trim().toLowerCase();
