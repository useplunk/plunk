import type {AuthMethod, Project, Role} from '@plunk/db';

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
  contactCount: number;
  lastCampaignSentAt: Date | string | null;
  hasEnabledWorkflow: boolean;
}

/**
 * The current user's two-factor setup, as returned by GET /users/@me/mfa.
 */
export interface MfaStatus {
  /** Whether this instance lets users set up two-factor authentication (TWO_FACTOR_ENABLED). */
  available: boolean;
  /** Whether the user has a confirmed authenticator app. */
  totpEnabled: boolean;
  /** When the authenticator app was confirmed. */
  totpEnabledAt: Date | null;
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
 * POST /auth/login when the password was right and the account has a second factor. No session
 * cookie is set; the client sends `challenge` with a code to POST /auth/login/mfa.
 */
export interface LoginMfaRequired {
  success: 'mfa';
  data: {
    challenge: string;
    /** Second factors the user can answer with. Passkeys would join this list. */
    methods: ('totp' | 'recovery')[];
  };
}
