import type {AuthMethod, EmailStatus, Project, Role} from '@plunk/db';

/**
 * The authenticated user's own account, as returned by GET /users/@me.
 *
 * Deliberately narrower than the Prisma `User`: the password hash must never
 * leave the API.
 */
export interface AccountUser {
  id: string;
  email: string;
  type: AuthMethod;
  emailVerified: boolean;
  /**
   * Whether the dashboard should ask this user to verify their address.
   *
   * Not the same as `!emailVerified`: verification only means anything when the
   * instance has platform email configured. Without it no verification mail can
   * be sent and nothing is gated on it, so an unverified account is inert.
   */
  emailVerificationRequired: boolean;
  createdAt: Date;
}

/** A project as the API returns it. Secret keys are listed through the API keys endpoints. */
export type ProjectRecord = Project;

/**
 * A project the current user belongs to, with their role in it.
 * Returned by GET /users/@me/projects.
 */
export type ProjectWithRole = ProjectRecord & {role: Role};

/** GET /projects/:id/setup-state: how far a project has come, for the onboarding steps. */
export interface ProjectSetupState {
  hasSubscription: boolean;
  hasVerifiedDomain: boolean;
  /** Without the project's own members: a first email to yourself makes you a contact too. */
  contactCount: number;
  lastCampaignSentAt: Date | string | null;
  hasEnabledWorkflow: boolean;
  hasTemplate: boolean;
  /** Whether anything was made in it yet: a template, a workflow or a campaign, in use or not. */
  hasContent: boolean;
  /** Whether an email ever left for its recipient. One that failed or bounced doesn't count. */
  hasSentEmail: boolean;
  /** Of the last email the project sent, however it was sent. Null when it never sent one. */
  latestEmailStatus: EmailStatus | null;
}

export type MfaMethod = 'passkey' | 'totp' | 'recovery';

/** A confirmed second factor: the authenticator app, or one passkey. */
export interface MfaFactorSummary {
  id: string;
  type: 'passkey' | 'totp';
  /** What the user calls a passkey; null for the authenticator app. */
  name: string | null;
  addedAt: Date;
  lastUsedAt: Date | null;
}

/**
 * The current user's two-factor setup, as returned by GET /users/@me/mfa. It is on while there is
 * at least one factor.
 */
export interface MfaStatus {
  /** Whether this instance lets users set up two-factor authentication (TWO_FACTOR_ENABLED). */
  available: boolean;
  /** Whether passkeys can be added: also needs the dashboard on HTTPS and a domain name. */
  passkeysAvailable: boolean;
  /** Oldest first. */
  factors: MfaFactorSummary[];
  /** What the user can confirm with, the preferred one first. Empty while 2FA is off. */
  methods: MfaMethod[];
  /** Unused recovery codes left. */
  recoveryCodesRemaining: number;
}

/**
 * Returned by POST /users/@me/mfa/totp: what the user adds to their authenticator app.
 */
export interface MfaTotpSetup {
  /** The base32 secret, for typing into the app by hand. */
  secret: string;
  /** The otpauth:// URI the QR code encodes. */
  uri: string;
}

/**
 * Returned when recovery codes are issued. Shown once: only their hashes are stored.
 */
export interface MfaRecoveryCodes {
  recoveryCodes: string[];
}

/**
 * Returned when a factor is confirmed. The first one comes with recovery codes; later ones leave
 * the codes the user already saved alone, so this is null.
 */
export interface MfaFactorAdded {
  recoveryCodes: string[] | null;
}

/**
 * POST /auth/login when the password was right and the account has a second factor. No session
 * cookie is set; the client sends `challenge` with a code or a passkey to POST /auth/login/mfa.
 */
export interface LoginMfaRequired {
  success: 'mfa';
  data: {
    challenge: string;
    /** Second factors the user can answer with, the preferred one first. */
    methods: MfaMethod[];
  };
}
