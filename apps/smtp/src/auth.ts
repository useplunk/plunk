import {apiKeyState, hasApiKeyPermission} from '@plunk/shared';
import type {ApiKeyPermissions} from '@plunk/shared';
import {hashApiKey, parseApiKey} from '@plunk/shared/api-keys';

import {prisma} from './database/prisma.js';

/** What a session remembers about the key it authenticated with. */
export interface SmtpKey {
  projectId: string;
  apiKeyId: string;
  /** Forwarded to /v1/send as the Bearer token, so the API checks everything again. */
  key: string;
  /** null when the key may send from any of the project's domains */
  domainIds: string[] | null;
}

export class SmtpAuthError extends Error {
  public constructor(
    message: string,
    public readonly responseCode: number,
  ) {
    super(message);
  }
}

/**
 * Checks an SMTP AUTH password the way the API checks a Bearer token: format and checksum, lookup
 * by hash, revoked, expired, and `emails: write` (the only thing SMTP can do). Failures are 535.
 * No legacy fallback through projects.secret here: migrated keys are already in api_keys.
 */
export async function authenticateSmtpKey(password: string): Promise<SmtpKey> {
  if (parseApiKey(password).format === 'INVALID') {
    throw new SmtpAuthError('Invalid API key', 535);
  }

  const row = await prisma.apiKey.findUnique({
    where: {hash: hashApiKey(password)},
    select: {
      id: true,
      projectId: true,
      fullAccess: true,
      permissions: true,
      domainRestricted: true,
      expiresAt: true,
      revokedAt: true,
      domains: {select: {domainId: true}},
    },
  });

  if (!row) {
    throw new SmtpAuthError('Invalid API key', 535);
  }
  const state = apiKeyState(row);
  if (state === 'revoked') {
    throw new SmtpAuthError('This API key has been revoked', 535);
  }
  if (state === 'expired') {
    throw new SmtpAuthError('This API key has expired', 535);
  }
  if (!hasApiKeyPermission({fullAccess: row.fullAccess, permissions: row.permissions as ApiKeyPermissions}, 'emails', 'write')) {
    throw new SmtpAuthError('This API key needs emails: write to send over SMTP', 535);
  }

  return {
    projectId: row.projectId,
    apiKeyId: row.id,
    key: password,
    domainIds: row.domainRestricted ? row.domains.map(d => d.domainId) : null,
  };
}

/**
 * MAIL FROM: the sender's domain must be a verified domain of the key's project and, for a key
 * with a domain limit, one of its domains. Failures are 550.
 */
export async function checkSmtpSender(key: SmtpKey, address: string): Promise<void> {
  const senderDomain = address.split('@')[1];

  const domain = senderDomain
    ? await prisma.domain.findFirst({
        where: {projectId: key.projectId, domain: senderDomain, verified: true},
        select: {id: true},
      })
    : null;

  if (!domain) {
    throw new SmtpAuthError('Sender domain is not verified or not associated with your account', 550);
  }

  if (key.domainIds && !key.domainIds.includes(domain.id)) {
    throw new SmtpAuthError('This API key is not allowed to send from this domain', 550);
  }
}
