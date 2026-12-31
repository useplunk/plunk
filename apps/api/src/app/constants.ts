import dotenv from 'dotenv';

import {isPasskeyDomain, supportsPasskeys} from '../utils/passkeyDomain.js';
import type {ReasoningEffort} from '../utils/phishingModel.js';

dotenv.config({quiet: true});

/**
 * Read an environment variable, falling back to `defaultValue` when it is unset or empty.
 * Throws when there is no value and no default.
 */
export function validateEnv<T extends string = string>(key: keyof NodeJS.ProcessEnv, defaultValue?: T): T {
  const value = process.env[key] as T | undefined;

  if (!value) {
    if (typeof defaultValue !== 'undefined') {
      return defaultValue;
    } else {
      throw new Error(`${key} is not defined in environment variables`);
    }
  }

  return value;
}

// Environment
export const NODE_ENV = validateEnv<'development' | 'production' | 'test'>('NODE_ENV', 'development');
export const JWT_SECRET = validateEnv('JWT_SECRET');
export const PORT = Number(validateEnv('PORT', '8080'));

const stripTrailingSlashes = (value: string) => value.trim().replace(/\/+$/, '');

// URLs
export const API_URI = stripTrailingSlashes(validateEnv('API_URI'));
export const DASHBOARD_URI = stripTrailingSlashes(validateEnv('DASHBOARD_URI'));
export const LANDING_URI = stripTrailingSlashes(validateEnv('LANDING_URI'));
// Optional: an install without the documentation site leaves it unset
export const WIKI_URI = stripTrailingSlashes(validateEnv('WIKI_URI', ''));
// Optional: the address of the hosted MCP server, such as https://mcp.example.com. Served by this
// API, and off when unset. Connected apps are tied to it, so changing it disconnects all of them.
export const MCP_URI = stripTrailingSlashes(validateEnv('MCP_URI', ''));
export const MCP_ENABLED = MCP_URI !== '';

// S3-compatible storage (Minio)
export const S3_ENDPOINT = validateEnv('S3_ENDPOINT', 'http://minio:9000');
export const S3_ACCESS_KEY_ID = validateEnv('S3_ACCESS_KEY_ID', '');
export const S3_ACCESS_KEY_SECRET = validateEnv('S3_ACCESS_KEY_SECRET', '');
export const S3_BUCKET = validateEnv('S3_BUCKET', 'uploads');
export const S3_PUBLIC_URL = validateEnv('S3_PUBLIC_URL', '');
export const S3_FORCE_PATH_STYLE = validateEnv('S3_FORCE_PATH_STYLE', 'true') === 'true';
// Optional folder inside the bucket for uploads (e.g. `plunk`), so the bucket can be
// shared with other applications. Leading and trailing slashes are ignored.
export const S3_PREFIX = validateEnv('S3_PREFIX', '')
  .trim()
  .replace(/^\/+|\/+$/g, '');
export const S3_ENABLED = S3_ACCESS_KEY_ID !== '' && S3_ACCESS_KEY_SECRET !== '';

// AWS SES (required for email sending)
export const AWS_SES_REGION = validateEnv('AWS_SES_REGION');
export const AWS_SES_ACCESS_KEY_ID = validateEnv('AWS_SES_ACCESS_KEY_ID');
export const AWS_SES_SECRET_ACCESS_KEY = validateEnv('AWS_SES_SECRET_ACCESS_KEY');

// Custom MAIL FROM subdomain used to construct `<subdomain>.<your-domain>`
// when a domain is added. Defaults to `plunk`. Override when `plunk.<your-domain>`
// is already used for something else (e.g. a CDN), since the MAIL FROM hostname
// needs MX + TXT records that can't coexist with a CNAME.
export const MAIL_FROM_SUBDOMAIN = validateEnv('MAIL_FROM_SUBDOMAIN', '').trim() || 'plunk';

// Email Processing Rate Limit (optional override)
// If not set, will automatically fetch from AWS SES account quota
// Set this to override AWS quota (useful for setting lower limits or testing)
export const EMAIL_RATE_LIMIT_PER_SECOND = process.env.EMAIL_RATE_LIMIT_PER_SECOND
  ? Number(process.env.EMAIL_RATE_LIMIT_PER_SECOND)
  : undefined;

// Email Worker Concurrency (optional override)
// If not set, concurrency is derived from the effective rate limit so a higher
// SES quota actually translates into higher throughput. Set this to pin a fixed
// value (useful when Prisma pool size or memory is the binding constraint).
export const EMAIL_WORKER_CONCURRENCY = process.env.EMAIL_WORKER_CONCURRENCY
  ? Number(process.env.EMAIL_WORKER_CONCURRENCY)
  : undefined;

// Upper bound for auto-derived concurrency. Raise this if you have a large SES
// quota AND have sized the Prisma connection pool accordingly.
export const EMAIL_WORKER_MAX_CONCURRENCY = process.env.EMAIL_WORKER_MAX_CONCURRENCY
  ? Number(process.env.EMAIL_WORKER_MAX_CONCURRENCY)
  : 50;

// Storage
export const REDIS_URL = validateEnv('REDIS_URL');
export const DATABASE_URL = validateEnv('DATABASE_URL');
export const DIRECT_DATABASE_URL = validateEnv('DIRECT_DATABASE_URL');

// OAuth (optional - for social login)
export const GITHUB_OAUTH_CLIENT = validateEnv('GITHUB_OAUTH_CLIENT', '');
export const GITHUB_OAUTH_SECRET = validateEnv('GITHUB_OAUTH_SECRET', '');
export const GITHUB_OAUTH_ENABLED = GITHUB_OAUTH_CLIENT !== '' && GITHUB_OAUTH_SECRET !== '';

export const GOOGLE_OAUTH_CLIENT = validateEnv('GOOGLE_OAUTH_CLIENT', '');
export const GOOGLE_OAUTH_SECRET = validateEnv('GOOGLE_OAUTH_SECRET', '');
export const GOOGLE_OAUTH_ENABLED = GOOGLE_OAUTH_CLIENT !== '' && GOOGLE_OAUTH_SECRET !== '';

// AUTHENTIK_OAUTH_URL is the address of your Authentik, e.g. https://auth.example.com
export const AUTHENTIK_OAUTH_URL = validateEnv('AUTHENTIK_OAUTH_URL', '');
export const AUTHENTIK_OAUTH_CLIENT = validateEnv('AUTHENTIK_OAUTH_CLIENT', '');
export const AUTHENTIK_OAUTH_SECRET = validateEnv('AUTHENTIK_OAUTH_SECRET', '');
export const AUTHENTIK_OAUTH_ENABLED =
  AUTHENTIK_OAUTH_URL !== '' && AUTHENTIK_OAUTH_CLIENT !== '' && AUTHENTIK_OAUTH_SECRET !== '';

// Cloudflare Turnstile (optional - captcha on email/password login and signup)
export const TURNSTILE_SITE_KEY = validateEnv('TURNSTILE_SITE_KEY', '');
export const TURNSTILE_SECRET_KEY = validateEnv('TURNSTILE_SECRET_KEY', '');
export const TURNSTILE_ENABLED = TURNSTILE_SITE_KEY !== '' && TURNSTILE_SECRET_KEY !== '';

// Stripe (optional - if not set, billing features are disabled)
export const STRIPE_SK = validateEnv('STRIPE_SK', '');
export const STRIPE_WEBHOOK_SECRET = validateEnv('STRIPE_WEBHOOK_SECRET', '');
export const STRIPE_ENABLED = STRIPE_SK !== '' && STRIPE_WEBHOOK_SECRET !== '';

// Stripe Pricing Configuration
export const STRIPE_PRICE_EMAIL_USAGE = validateEnv('STRIPE_PRICE_EMAIL_USAGE', ''); // Metered usage price for pay-per-email
export const STRIPE_METER_EVENT_NAME = validateEnv('STRIPE_METER_EVENT_NAME', 'emails'); // Meter event name (API key in Stripe)

// Email Tracking
export const SES_CONFIGURATION_SET = validateEnv('SES_CONFIGURATION_SET', 'plunk-configuration-set');
// Projects can only turn tracking off when there is a set without it
export const SES_CONFIGURATION_SET_NO_TRACKING = validateEnv('SES_CONFIGURATION_SET_NO_TRACKING', '');
export const TRACKING_TOGGLE_ENABLED = SES_CONFIGURATION_SET_NO_TRACKING !== '';

// SMTP Server Configuration (optional)
// SMTP server can run with or without a domain (runs without TLS in dev mode)
// Check if we should enable SMTP features in the UI
export const SMTP_DOMAIN = validateEnv('SMTP_DOMAIN', 'localhost');
export const SMTP_PORT_SECURE = Number(validateEnv('PORT_SECURE', '465'));
export const SMTP_PORT_SUBMISSION = Number(validateEnv('PORT_SUBMISSION', '587'));
// The Docker image starts without the SMTP relay when this is true (default: false)
const DISABLE_SMTP = process.env.DISABLE_SMTP === 'true';
// Enable SMTP features only when explicitly enabled via env or when a non-default domain is configured
export const SMTP_ENABLED =
  !DISABLE_SMTP &&
  (process.env.SMTP_ENABLED === 'true' || (SMTP_DOMAIN !== 'localhost' && NODE_ENV !== 'development'));

export const PLUNK_API_KEY = validateEnv('PLUNK_API_KEY', '');
export const PLUNK_FROM_ADDRESS = validateEnv('PLUNK_FROM_ADDRESS', '');
export const PLUNK_ENABLED = PLUNK_API_KEY !== '' && PLUNK_FROM_ADDRESS !== '';

// Security (optional)
// Controls whether projects are automatically disabled when bounce/complaint rate thresholds are exceeded
// Useful for self-hosters who want to manage project status manually
export const AUTO_PROJECT_DISABLE = validateEnv('AUTO_PROJECT_DISABLE', 'true') === 'true';

// Notifications (optional): ntfy topic for operator alerts; unset skips them
export const NTFY_URL = validateEnv('NTFY_URL', '');

// Logging: set REQUEST_LOGGING=false to stop writing every API request to the database
export const REQUEST_LOGGING_ENABLED = validateEnv<string>('REQUEST_LOGGING', 'true') !== 'false';

// Self-hosting Configuration (optional)
// When true, new user signups are refused (default: false)
export const DISABLE_SIGNUPS = process.env.DISABLE_SIGNUPS === 'true';
// Controls whether email validation checks are performed on signup (default: false)
export const VERIFY_EMAIL_ON_SIGNUP = process.env.VERIFY_EMAIL_ON_SIGNUP === 'true';
// Controls whether the sponsor link is shown in the dashboard navigation (default: true)
// Disable this on hosted instances where sponsorship prompts are not relevant
export const SHOW_SPONSOR = validateEnv('SHOW_SPONSOR', 'true') === 'true';

// Idempotency (optional)
// How long a used Idempotency-Key stays claimed before it can be reused (default: 24 hours)
export const IDEMPOTENCY_KEY_TTL_HOURS = Number(validateEnv('IDEMPOTENCY_KEY_TTL_HOURS', '24'));

// API Rate Limiting
// Per-project token buckets on the high-traffic endpoints. Each bucket has a
// sustained rate (tokens refilled per second) and a burst ceiling (how many
// requests can arrive at once before throttling starts). The rates below are set
// well above normal usage — they exist to cap abuse and runaway integrations, not
// to shape ordinary traffic.
//
// Opt-in: an existing deployment must never start refusing a caller's traffic
// because it pulled a new version. Set RATE_LIMIT_ENABLED=true to switch it on,
// then optionally set an individual *_PER_SECOND to 0 to disable just that bucket.
export const RATE_LIMIT_ENABLED = process.env.RATE_LIMIT_ENABLED === 'true';

// POST /v1/track — highest volume: event ingestion from servers and browsers
export const RATE_LIMIT_TRACK_PER_SECOND = Number(validateEnv('RATE_LIMIT_TRACK_PER_SECOND', '100'));
export const RATE_LIMIT_TRACK_BURST = Number(validateEnv('RATE_LIMIT_TRACK_BURST', '200'));

// POST /v1/send — also bounded by the project's billing limit
export const RATE_LIMIT_SEND_PER_SECOND = Number(validateEnv('RATE_LIMIT_SEND_PER_SECOND', '20'));
export const RATE_LIMIT_SEND_BURST = Number(validateEnv('RATE_LIMIT_SEND_BURST', '50'));

// Contact writes (create/update/delete) — real-time sync from external systems
export const RATE_LIMIT_CONTACTS_PER_SECOND = Number(validateEnv('RATE_LIMIT_CONTACTS_PER_SECOND', '50'));
export const RATE_LIMIT_CONTACTS_BURST = Number(validateEnv('RATE_LIMIT_CONTACTS_BURST', '100'));

// Email Verification & Password Reset
export const TOKEN_EXPIRY_SECONDS = 3600; // 1 hour
export const EMAIL_VERIFICATION_RATE_LIMIT = 3; // Max 3 emails per hour
export const PASSWORD_RESET_RATE_LIMIT = 3; // Max 3 emails per hour
export const EMAIL_VERIFICATION_RATE_WINDOW = 3600; // 1 hour in seconds
export const PASSWORD_RESET_RATE_WINDOW = 3600; // 1 hour in seconds
// Authenticated password change: bounds guesses at the current password
export const PASSWORD_CHANGE_RATE_LIMIT = 5; // Max 5 attempts per window
export const PASSWORD_CHANGE_RATE_WINDOW = 900; // 15 minutes in seconds

// Two-factor authentication (optional)
// TWO_FACTOR_ENABLED lets password users set up an authenticator app or a passkey. Users who already
// set one up are always asked for it at login, even if the flag is turned off later, so turning it
// off never silently drops anyone's second factor.
export const TWO_FACTOR_ENABLED = process.env.TWO_FACTOR_ENABLED === 'true';
// 32 random bytes, base64-encoded (`openssl rand -base64 32`). Encrypts TOTP secrets and keys the
// recovery-code hashes, so changing it invalidates every user's 2FA setup.
export const TWO_FACTOR_ENCRYPTION_KEY = validateEnv('TWO_FACTOR_ENCRYPTION_KEY', '');

if (
  (TWO_FACTOR_ENABLED || TWO_FACTOR_ENCRYPTION_KEY !== '') &&
  Buffer.from(TWO_FACTOR_ENCRYPTION_KEY, 'base64').length !== 32
) {
  throw new Error(
    'TWO_FACTOR_ENCRYPTION_KEY must be 32 base64-encoded bytes when two-factor authentication is enabled. Generate one with `openssl rand -base64 32`.',
  );
}

// The domain passkeys are bound to (the WebAuthn RP ID): the dashboard's hostname, or a parent domain
// of it. Changing it makes every passkey on the instance stop working.
export const PASSKEY_RP_ID = validateEnv('PASSKEY_RP_ID', new URL(DASHBOARD_URI).hostname);
// Browsers only offer passkeys on HTTPS or localhost, and never on an IP address
export const PASSKEYS_AVAILABLE = supportsPasskeys(DASHBOARD_URI);

if (!isPasskeyDomain(PASSKEY_RP_ID, DASHBOARD_URI)) {
  throw new Error(
    `PASSKEY_RP_ID must be the hostname of DASHBOARD_URI (${new URL(DASHBOARD_URI).hostname}) or a parent domain of it, without a scheme or port.`,
  );
}

// Second-factor attempts per user, across login challenges and account settings
export const TWO_FACTOR_ATTEMPT_LIMIT = 10;
export const TWO_FACTOR_ATTEMPT_WINDOW = 900; // 15 minutes in seconds

// Phishing Detection (optional)
// OpenRouter API integration for content safety checks
export const OPENROUTER_API_KEY = validateEnv('OPENROUTER_API_KEY', '');
export const OPENROUTER_MODEL = validateEnv('OPENROUTER_MODEL', 'anthropic/claude-3-haiku');
// How much the model may reason before answering, passed to OpenRouter as reasoning.effort.
// Models that cannot reason ignore it; `none` turns reasoning off on models where that is possible.
export const OPENROUTER_REASONING_EFFORT = validateEnv<ReasoningEffort>(
  'OPENROUTER_REASONING_EFFORT',
  'low',
);
export const PHISHING_DETECTION_SAMPLE_RATE = Number(validateEnv('PHISHING_DETECTION_SAMPLE_RATE', '0.1')); // Share of established projects' emails checked
// Share of new projects' (under 30 days) other emails checked; their first email of each kind is always checked
export const PHISHING_NEW_PROJECT_SAMPLE_RATE = Number(validateEnv('PHISHING_NEW_PROJECT_SAMPLE_RATE', '0.05'));
export const PHISHING_DETECTION_ENABLED = OPENROUTER_API_KEY !== '';
export const PHISHING_CONFIDENCE_THRESHOLD = Number(validateEnv('PHISHING_CONFIDENCE_THRESHOLD', '95')); // Confidence % required to auto-disable project from a single detection
export const PHISHING_CUMULATIVE_THRESHOLD = Number(validateEnv('PHISHING_CUMULATIVE_THRESHOLD', '3')); // Number of phishing detections before auto-disable (default 3)
export const PHISHING_CUMULATIVE_WINDOW_MS = Number(validateEnv('PHISHING_CUMULATIVE_WINDOW_MS', '3600000')); // Time window for cumulative tracking in ms (default 1 hour)
// Whether a confirmed verdict disables an established project that is sending at its usual volume.
// Off: it is flagged for review and recorded in the shadow list (Keys.Security.phishingShadow) instead.
// New projects, and established ones in a volume spike, are disabled either way.
export const PHISHING_DISABLE_ESTABLISHED = validateEnv<string>('PHISHING_DISABLE_ESTABLISHED', 'false') === 'true';
