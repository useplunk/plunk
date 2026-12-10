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
] as const satisfies ReadonlyArray<{id: string; label: string; levels: readonly ApiKeyLevel[]}>;

export type ApiKeyResource = (typeof API_KEY_RESOURCES)[number]['id'];

/** resource -> level. A missing resource means no access. */
export type ApiKeyPermissions = Partial<Record<ApiKeyResource, ApiKeyLevel>>;

export type ApiKeyTemplateId = 'full' | 'backend' | 'send' | 'read';

export type ApiKeyTemplate = {
  id: ApiKeyTemplateId;
  label: string;
  description: string;
  fullAccess: boolean;
  permissions: ApiKeyPermissions;
};

/**
 * Starting points in the create dialog. Not stored: a key matches a template when its access is
 * exactly the template's, which is how the dashboard labels it.
 */
export const API_KEY_TEMPLATES: readonly ApiKeyTemplate[] = [
  {
    id: 'full',
    label: 'Full access',
    description: 'Everything the API can do in this project.',
    fullAccess: true,
    permissions: {},
  },
  {
    id: 'backend',
    label: 'App backend',
    description: 'Send email, track events and keep contacts in sync.',
    fullAccess: false,
    permissions: {emails: 'write', contacts: 'write', events: 'write'},
  },
  {
    id: 'send',
    label: 'Send emails',
    description: 'Transactional email from your code or over SMTP.',
    fullAccess: false,
    permissions: {emails: 'write'},
  },
  {
    id: 'read',
    label: 'Read only',
    description: 'View everything, change nothing. For reporting and dashboards.',
    fullAccess: false,
    permissions: Object.fromEntries(API_KEY_RESOURCES.map(resource => [resource.id, 'read'])) as ApiKeyPermissions,
  },
];

export function matchApiKeyTemplate(key: {fullAccess: boolean; permissions: ApiKeyPermissions}): ApiKeyTemplate | null {
  return (
    API_KEY_TEMPLATES.find(template => {
      if (template.fullAccess || key.fullAccess) return template.fullAccess === key.fullAccess;
      return API_KEY_RESOURCES.every(({id}) => template.permissions[id] === key.permissions[id]);
    }) ?? null
  );
}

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

export type ApiKeyState = 'active' | 'rolled' | 'expired' | 'revoked';

type KeyLifecycle = {
  revokedAt: Date | string | null;
  expiresAt: Date | string | null;
  replacedById?: string | null;
};

/**
 * Where a key is in its life. The API, the SMTP relay and the dashboard all read it from here.
 * Revoked wins over expired, and expired over rolled: a rolled key works until its overlap ends.
 */
export function apiKeyState(key: KeyLifecycle, now = new Date()): ApiKeyState {
  if (key.revokedAt) {
    return 'revoked';
  }
  if (key.expiresAt && new Date(key.expiresAt).getTime() <= now.getTime()) {
    return 'expired';
  }
  return key.replacedById ? 'rolled' : 'active';
}

export type ApiKeyAction = 'edit' | 'roll' | 'revoke';

const ACTION_PAST: Record<ApiKeyAction, string> = {edit: 'edited', roll: 'rolled', revoke: 'revoked'};

/**
 * Why `action` is refused for this key, or null when it is allowed. The API rejects with this
 * reason and the dashboard offers only the allowed actions, so the two can't drift apart.
 * A rolled key can still be revoked (to end its overlap early); edits belong on its replacement.
 */
export function apiKeyActionBlocker(key: KeyLifecycle, action: ApiKeyAction, now = new Date()): string | null {
  const done = ACTION_PAST[action];
  const state = apiKeyState(key, now);
  if (state === 'revoked') {
    return `This key was revoked and can't be ${done}.`;
  }
  if (state === 'expired') {
    return `This key has expired and can't be ${done}.`;
  }
  if (state === 'rolled' && action !== 'revoke') {
    return `This key was already rolled and can't be ${done}. Use its replacement.`;
  }
  return null;
}
