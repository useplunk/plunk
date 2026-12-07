/**
 * What a secret API key may do. Browser-safe: the dashboard renders the same table the API enforces.
 * Key generation and hashing are in `@plunk/shared/api-keys` (server-only).
 */

export type ApiKeyLevel = 'read' | 'write';

export const API_KEY_RESOURCES = [
  {id: 'emails', label: 'Emails', levels: ['read', 'write']},
  {id: 'contacts', label: 'Contacts', levels: ['read', 'write']},
  {id: 'segments', label: 'Segments', levels: ['read', 'write']},
  {id: 'campaigns', label: 'Campaigns', levels: ['read', 'write']},
  {id: 'templates', label: 'Templates', levels: ['read', 'write']},
  {id: 'workflows', label: 'Workflows', levels: ['read', 'write']},
  {id: 'events', label: 'Events', levels: ['read', 'write']},
  {id: 'domains', label: 'Domains', levels: ['read', 'write']},
  {id: 'analytics', label: 'Analytics', levels: ['read']},
  {id: 'project', label: 'Project', levels: ['read']},
] as const satisfies ReadonlyArray<{id: string; label: string; levels: readonly ApiKeyLevel[]}>;

export type ApiKeyResource = (typeof API_KEY_RESOURCES)[number]['id'];

/** resource -> level. A missing resource means no access. */
export type ApiKeyPermissions = Partial<Record<ApiKeyResource, ApiKeyLevel>>;

export const MAX_ACTIVE_API_KEYS = 50;

export const API_KEY_ROLL_WINDOWS = ['now', '1h', '24h', '7d'] as const;
export type ApiKeyRollWindow = (typeof API_KEY_ROLL_WINDOWS)[number];

export const API_KEY_ROLL_WINDOW_MS: Record<ApiKeyRollWindow, number> = {
  now: 0,
  '1h': 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
};

export function hasApiKeyPermission(
  key: {fullAccess: boolean; permissions: ApiKeyPermissions},
  resource: ApiKeyResource,
  level: ApiKeyLevel,
): boolean {
  if (key.fullAccess) {
    return true;
  }
  const granted = key.permissions[resource];
  if (!granted) {
    return false;
  }
  return level === 'read' || granted === 'write';
}

/** Rank so "write includes read" compares as a number. */
const RANK: Record<ApiKeyLevel | 'none', number> = {none: 0, read: 1, write: 2};

type KeyScope = {
  fullAccess: boolean;
  permissions: ApiKeyPermissions;
  domainRestricted: boolean;
  domainIds: string[];
};

/**
 * Whether `next` can do anything `current` could not: more access, or fewer sending-domain limits.
 * Widening edits need the same identity check as creating a key; narrowing ones do not.
 */
export function isApiKeyWidening(current: KeyScope, next: KeyScope): boolean {
  if (next.fullAccess && !current.fullAccess) {
    return true;
  }
  if (!next.fullAccess && !current.fullAccess) {
    for (const {id} of API_KEY_RESOURCES) {
      if (RANK[next.permissions[id] ?? 'none'] > RANK[current.permissions[id] ?? 'none']) {
        return true;
      }
    }
  }
  if (current.domainRestricted) {
    if (!next.domainRestricted) {
      return true;
    }
    const allowed = new Set(current.domainIds);
    if (next.domainIds.some(id => !allowed.has(id))) {
      return true;
    }
  }
  return false;
}

/** "Full access" or "Custom (4)" for lists, where 4 is the number of resources granted. */
export function describeApiKeyAccess(key: {fullAccess: boolean; permissions: ApiKeyPermissions}): string {
  if (key.fullAccess) {
    return 'Full access';
  }
  return `Custom (${Object.keys(key.permissions).length})`;
}
