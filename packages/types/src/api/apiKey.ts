/**
 * A secret API key as the dashboard sees it. Never carries the hash; the plaintext key appears only
 * in the response that creates it (`ApiKeyWithSecret`).
 */
export interface ApiKeyMetadata {
  id: string;
  name: string;
  lastFour: string;
  format: 'LEGACY' | 'V1';
  fullAccess: boolean;
  /** resource -> level; see API_KEY_RESOURCES in @plunk/shared */
  permissions: Partial<Record<string, 'read' | 'write'>>;
  domainRestricted: boolean;
  domains: {id: string; domain: string}[];
  expiresAt: string | null;
  createdAt: string;
  createdByEmail: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  revokedByEmail: string | null;
  revokeReason: string | null;
  /** Set once the key has been rolled; it keeps working until `expiresAt`. */
  replacedById: string | null;
}

export interface ApiKeyWithSecret extends ApiKeyMetadata {
  /** The full key. Shown once. */
  key: string;
}

export interface ApiKeyList {
  keys: ApiKeyMetadata[];
  /** Keys that can still be used (not revoked, not expired) and keys that can't. */
  counts: {active: number; inactive: number};
}

export interface StepUpResult {
  /** When the dashboard has to ask for a code again. */
  expiresAt: string;
}
