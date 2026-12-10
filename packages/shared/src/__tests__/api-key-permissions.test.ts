import {describe, expect, it} from 'vitest';

import {API_KEY_TEMPLATES, matchApiKeyTemplate} from '../api-key-permissions.js';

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
