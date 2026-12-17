import type {NextFunction, Request, Response} from 'express';
import {describe, expect, it, vi} from 'vitest';

import type {AuthResponse} from '../authContext.js';
import {ErrorCode, HttpException} from '../../exceptions/index.js';
import {assertApiKeyPermission, dashboardOnly, requireAnyPermission, requirePermission} from '../permissions.js';

function call(middleware: (req: Request, res: Response, next: NextFunction) => void, auth: AuthResponse) {
  const next = vi.fn() as unknown as NextFunction;
  middleware({} as Request, {locals: {auth}} as unknown as Response, next);
  const arg = vi.mocked(next).mock.calls[0]?.[0] as unknown;
  return arg instanceof HttpException ? arg : undefined;
}

const key = (fullAccess: boolean, permissions: Record<string, 'read' | 'write'> = {}): AuthResponse => ({
  type: 'apiKey',
  projectId: 'p',
  apiKeyId: 'k',
  permissions: {fullAccess, permissions},
  domainRestriction: null,
});

describe('requirePermission', () => {
  it('lets a full-access key do anything', () => {
    expect(call(requirePermission('campaigns', 'write'), key(true))).toBeUndefined();
    expect(call(requirePermission('analytics', 'read'), key(true))).toBeUndefined();
  });

  it('treats write as including read', () => {
    expect(call(requirePermission('contacts', 'read'), key(false, {contacts: 'write'}))).toBeUndefined();
  });

  it('refuses write to a read-only key, naming what is missing', () => {
    const error = call(requirePermission('contacts', 'write'), key(false, {contacts: 'read'}));
    expect(error?.code).toBe(403);
    expect(error?.errorCode).toBe(ErrorCode.API_KEY_PERMISSION_DENIED);
    expect(error?.message).toBe('This API key needs contacts: write.');
  });

  it('refuses a resource the key does not list', () => {
    const error = call(requirePermission('campaigns', 'read'), key(false, {emails: 'write'}));
    expect(error?.errorCode).toBe(ErrorCode.API_KEY_PERMISSION_DENIED);
  });

  it('refuses a key with no grant at all', () => {
    const error = call(requirePermission('emails', 'read'), {type: 'apiKey', projectId: 'p'});
    expect(error?.errorCode).toBe(ErrorCode.API_KEY_PERMISSION_DENIED);
  });

  it('leaves dashboard sessions alone', () => {
    expect(call(requirePermission('campaigns', 'write'), {type: 'jwt', userId: 'u', projectId: 'p'})).toBeUndefined();
  });
});

describe('requireAnyPermission', () => {
  const upload = requireAnyPermission(['templates', 'write'], ['campaigns', 'write']);

  it('accepts a key with any one of the grants', () => {
    expect(call(upload, key(false, {templates: 'write'}))).toBeUndefined();
    expect(call(upload, key(false, {campaigns: 'write'}))).toBeUndefined();
  });

  it('names every acceptable grant when it refuses', () => {
    const error = call(upload, key(false, {templates: 'read'}));
    expect(error?.errorCode).toBe(ErrorCode.API_KEY_PERMISSION_DENIED);
    expect(error?.message).toBe('This API key needs templates: write or campaigns: write.');
  });
});

describe('assertApiKeyPermission', () => {
  const res = (auth: AuthResponse) => ({locals: {auth}}) as unknown as Response;

  it('throws for a key without the grant and passes one with it', () => {
    expect(() => assertApiKeyPermission(res(key(false, {emails: 'write'})), 'contacts', 'write')).toThrow(
      'This API key needs contacts: write.',
    );
    expect(() => assertApiKeyPermission(res(key(false, {contacts: 'write'})), 'contacts', 'write')).not.toThrow();
  });

  it('leaves dashboard sessions alone', () => {
    expect(() => assertApiKeyPermission(res({type: 'jwt', userId: 'u', projectId: 'p'}), 'contacts', 'write')).not.toThrow();
  });
});

describe('dashboardOnly', () => {
  it('refuses every API key, even with full access', () => {
    const error = call(dashboardOnly, key(true));
    expect(error?.code).toBe(403);
    expect(error?.errorCode).toBe(ErrorCode.DASHBOARD_ONLY);
  });

  it('lets dashboard sessions through', () => {
    expect(call(dashboardOnly, {type: 'jwt', userId: 'u', projectId: 'p'})).toBeUndefined();
  });
});
