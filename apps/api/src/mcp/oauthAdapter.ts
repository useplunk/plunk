import {createHash} from 'node:crypto';

import type {Prisma} from '@plunk/db';
import type {Adapter, AdapterPayload} from 'oidc-provider';

import {prisma} from '../database/prisma.js';

/**
 * An app that loses the answer to a refresh (a timeout, two windows refreshing at once) tries the
 * same token again. Reusing a spent refresh token otherwise counts as theft and disconnects the app.
 */
const REFRESH_REUSE_GRACE_MS = 30_000;

/** Tokens, codes and grants are found by hash, so a copy of the table contains nothing usable. */
export function oauthRecordId(model: string, id: string): string {
  return `${model}:${createHash('sha256').update(id).digest('hex')}`;
}

/** Stores what oidc-provider needs to remember in `oauth_records`. */
export class OauthAdapter implements Adapter {
  public constructor(private readonly model: string) {}

  public async upsert(id: string, {jti: _jti, ...payload}: AdapterPayload, expiresIn?: number): Promise<void> {
    const data = {
      model: this.model,
      payload: payload as Prisma.InputJsonObject,
      grantId: payload.grantId ?? null,
      expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000) : null,
    };

    await prisma.oauthRecord.upsert({
      where: {id: oauthRecordId(this.model, id)},
      create: {id: oauthRecordId(this.model, id), ...data},
      update: data,
    });
  }

  public async find(id: string): Promise<AdapterPayload | undefined> {
    const record = await prisma.oauthRecord.findUnique({where: {id: oauthRecordId(this.model, id)}});

    if (!record || (record.expiresAt && record.expiresAt <= new Date())) {
      return undefined;
    }

    const grace = this.model === 'RefreshToken' ? REFRESH_REUSE_GRACE_MS : 0;
    const consumed = record.consumedAt !== null && record.consumedAt.getTime() + grace <= Date.now();

    return {
      ...(record.payload as AdapterPayload),
      // Clients are the one model without a jti
      ...(this.model === 'Client' ? {} : {jti: id}),
      ...(consumed ? {consumed: true} : {}),
    };
  }

  public async consume(id: string): Promise<void> {
    // Only the first use counts, or reusing a token would keep extending its grace period
    await prisma.oauthRecord.updateMany({
      where: {id: oauthRecordId(this.model, id), consumedAt: null},
      data: {consumedAt: new Date()},
    });
  }

  public async destroy(id: string): Promise<void> {
    await prisma.oauthRecord.deleteMany({where: {id: oauthRecordId(this.model, id)}});
  }

  public async revokeByGrantId(grantId: string): Promise<void> {
    await prisma.oauthRecord.deleteMany({where: {grantId}});
  }

  // The device flow and OpenID sessions are the only users of these, and both are off
  public findByUserCode(): Promise<undefined> {
    return Promise.resolve(undefined);
  }

  public findByUid(): Promise<undefined> {
    return Promise.resolve(undefined);
  }
}

/**
 * Keeps no sessions: who is signed in is up to the Plunk session, checked on the consent page. A
 * second session here could disagree with it, for example after switching accounts.
 */
export class NoSessions implements Adapter {
  public async upsert(): Promise<void> {}
  public async find(): Promise<undefined> {}
  public async findByUserCode(): Promise<undefined> {}
  public async findByUid(): Promise<undefined> {}
  public async consume(): Promise<void> {}
  public async destroy(): Promise<void> {}
  public async revokeByGrantId(): Promise<void> {}
}
