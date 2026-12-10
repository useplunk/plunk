import {describe, expect, it} from 'vitest';

import {API_KEY_TEMPLATES, apiKeyActionBlocker, matchApiKeyTemplate} from '../api-key-permissions.js';

describe('matchApiKeyTemplate', () => {
  it('matches every template to itself', () => {
    for (const template of API_KEY_TEMPLATES) {
      expect(matchApiKeyTemplate(template)?.id).toBe(template.id);
    }
  });

  it('matches full access whatever permissions are stored with it', () => {
    expect(matchApiKeyTemplate({fullAccess: true, permissions: {emails: 'read'}})?.id).toBe('full');
  });

  it('needs the exact permissions, not a subset or superset', () => {
    expect(matchApiKeyTemplate({fullAccess: false, permissions: {emails: 'write', contacts: 'write'}})).toBeNull();
    expect(matchApiKeyTemplate({fullAccess: false, permissions: {emails: 'write', segments: 'read'}})).toBeNull();
    expect(matchApiKeyTemplate({fullAccess: false, permissions: {emails: 'read'}})).toBeNull();
  });
});

describe('apiKeyActionBlocker', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  const active = {revokedAt: null, replacedById: null, expiresAt: null};

  it('allows every action on an active key', () => {
    for (const action of ['edit', 'roll', 'revoke'] as const) {
      expect(apiKeyActionBlocker(active, action, now)).toBeNull();
    }
  });

  it('allows only revoke on a rolled key that is still in its overlap', () => {
    const rolled = {...active, replacedById: 'next-key', expiresAt: '2026-12-11T12:00:00Z'};
    expect(apiKeyActionBlocker(rolled, 'edit', now)).toMatch(/already rolled/);
    expect(apiKeyActionBlocker(rolled, 'roll', now)).toMatch(/already rolled/);
    expect(apiKeyActionBlocker(rolled, 'revoke', now)).toBeNull();
  });

  it('refuses everything on a revoked or expired key', () => {
    const revoked = {...active, revokedAt: '2026-12-09T12:00:00Z'};
    const expired = {...active, expiresAt: '2026-12-10T11:59:59Z'};
    for (const action of ['edit', 'roll', 'revoke'] as const) {
      expect(apiKeyActionBlocker(revoked, action, now)).toMatch(/revoked/);
      expect(apiKeyActionBlocker(expired, action, now)).toMatch(/expired/);
    }
  });
});
