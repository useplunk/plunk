/**
 * Canonical form of a domain name: trimmed and lowercased. DNS and AWS SES treat domains
 * case-insensitively, so `Example.com` and `example.com` are one SES identity. Every domain is
 * stored in this form (a CHECK constraint on domains.domain enforces it) and every lookup must
 * normalize its input first, or a mixed-case variant slips past ownership checks while still
 * acting on another project's SES identity.
 */
export const normalizeDomain = (domain: string): string => domain.trim().toLowerCase();

/** The email a new project sends to the person setting it up, from the domain they just verified. */
export function firstEmail(domain: string) {
  return {
    from: `hello@${domain}`,
    subject: `Hello from ${domain}`,
    body: `<p>It works. This is the first email from ${domain}, sent with Plunk.</p><p>You’ll find every email your project sends under Activity, with whether it was delivered and opened.</p>`,
  };
}
