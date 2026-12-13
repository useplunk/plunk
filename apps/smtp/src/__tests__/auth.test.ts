import {beforeEach, describe, expect, it} from 'vitest';

import {factories} from '../../../../test/helpers';
import {authenticateSmtpKey, checkSmtpSender} from '../auth.js';
import type {SmtpError} from '../errors.js';

async function refusal(promise: Promise<unknown>): Promise<SmtpError> {
  try {
    await promise;
  } catch (error) {
    return error as SmtpError;
  }
  throw new Error('expected a refusal');
}

describe('SMTP key checks', () => {
  let projectId: string;
  let legacySecret: string;

  beforeEach(async () => {
    const project = await factories.createProject();
    projectId = project.id;
    legacySecret = project.secret;
  });

  it('accepts a migrated legacy key', async () => {
    const key = await authenticateSmtpKey(legacySecret);
    expect(key).toMatchObject({projectId, key: legacySecret, domainIds: null});
  });

  it('accepts a new key with emails: write', async () => {
    const apiKey = await factories.createApiKey({projectId, fullAccess: false, permissions: {emails: 'write'}});
    const key = await authenticateSmtpKey(apiKey.key);
    expect(key.apiKeyId).toBe(apiKey.id);
  });

  it('refuses a key without emails: write with 535', async () => {
    const apiKey = await factories.createApiKey({projectId, fullAccess: false, permissions: {emails: 'read', contacts: 'write'}});
    const error = await refusal(authenticateSmtpKey(apiKey.key));
    expect(error.responseCode).toBe(535);
    expect(error.message).toContain('emails: write');
  });

  it('refuses revoked, expired, unknown and malformed keys with 535', async () => {
    const revoked = await factories.createApiKey({projectId, revokedAt: new Date()});
    const expired = await factories.createApiKey({projectId, expiresAt: new Date(Date.now() - 1000)});

    for (const password of [revoked.key, expired.key, 'sk_unknown', 'pk_public', 'sk_plunk_' + 'x'.repeat(49)]) {
      expect((await refusal(authenticateSmtpKey(password))).responseCode).toBe(535);
    }
  });

  it('refuses a sender outside the key\'s domain limit with 550', async () => {
    const allowed = await factories.createDomain({projectId, domain: 'allowed.com', verified: true});
    await factories.createDomain({projectId, domain: 'other.com', verified: true});
    const apiKey = await factories.createApiKey({projectId, domainIds: [allowed.id]});
    const key = await authenticateSmtpKey(apiKey.key);

    await expect(checkSmtpSender(key, 'hi@allowed.com')).resolves.toBeUndefined();
    expect((await refusal(checkSmtpSender(key, 'hi@other.com'))).responseCode).toBe(550);
    expect((await refusal(checkSmtpSender(key, 'hi@unknown.com'))).responseCode).toBe(550);
  });

  it('only accepts verified domains of the key\'s own project', async () => {
    const elsewhere = await factories.createProject();
    await factories.createDomain({projectId: elsewhere.id, domain: 'theirs.com', verified: true});
    const key = await authenticateSmtpKey(legacySecret);

    expect((await refusal(checkSmtpSender(key, 'hi@theirs.com'))).responseCode).toBe(550);
  });
});
