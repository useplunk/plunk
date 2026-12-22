// In production (Docker): Build-time values are replaced at container startup via sed

export const API_URI = process.env.NEXT_PUBLIC_API_URI || 'http://localhost:8080';
export const DASHBOARD_URI = process.env.NEXT_PUBLIC_DASHBOARD_URI || 'http://localhost:3000';
export const LANDING_URI = process.env.NEXT_PUBLIC_LANDING_URI || 'http://localhost:4000';
export const WIKI_URI = process.env.NEXT_PUBLIC_WIKI_URI || 'http://localhost:1000';

/**
 * The official site. Canonicals, social images and structured data name it on every install,
 * so a self-hosted copy of this site never claims to be the original.
 */
export const SITE_URL = 'https://www.useplunk.com';

/** The hosted service the examples on this site send through, whatever install serves the page. */
export const PUBLIC_API_URL = 'https://next-api.useplunk.com';
export const SEND_ENDPOINT = `${PUBLIC_API_URL}/v1/send`;
export const SMTP_HOST = 'next-smtp.useplunk.com';
export const MCP_URL = 'https://mcp.useplunk.com/mcp';
export const REPO_URL = 'https://github.com/useplunk/plunk';

/** The main door has one name across the site. */
export const SIGNUP_LABEL = 'Start for free';
export const SIGNUP_HREF = `${DASHBOARD_URI}/auth/signup`;

/** GitHub stars, rounded down to the thousand. Update by hand as the repository passes the next one. */
export const GITHUB_STARS_K = 5;

/**
 * The price per email on the paid plan, in euro, and the free plan's monthly allowance. Copy writes them out as
 * "€0.001" and "1,000 emails"; test/contracts/documentation.test.ts fails on any claim that disagrees with these.
 */
export const PRICE_PER_EMAIL_EUR = 0.001;
export const FREE_EMAILS_PER_MONTH = 1000;
