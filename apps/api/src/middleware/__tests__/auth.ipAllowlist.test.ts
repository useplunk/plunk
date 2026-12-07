import type {NextFunction, Request, Response} from 'express';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {ErrorCode, IpNotAllowed} from '../../exceptions/index.js';
import {IpAllowlistService} from '../../services/IpAllowlistService.js';
import {ProjectService} from '../../services/ProjectService.js';
import {requireSecretKey} from '../auth.js';

async function run(ip?: string) {
  const req = {
    headers: {authorization: 'Bearer sk_test'},
    method: 'POST',
    ip,
  } as unknown as Request;
  const res = {locals: {}} as unknown as Response;
  const next = vi.fn() as unknown as NextFunction;

  await requireSecretKey(req, res, next);

  return {res, next: vi.mocked(next)};
}

describe('requireSecretKey IP allowlist', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(ProjectService, 'secret').mockResolvedValue({id: 'project-1', disabled: false} as never);
  });

  it('lets an allowed address through', async () => {
    const check = vi.spyOn(IpAllowlistService, 'isRequestAllowed').mockResolvedValue(true);

    const {res, next} = await run('203.0.113.7');

    expect(check).toHaveBeenCalledWith('project-1', '203.0.113.7');
    expect(next).toHaveBeenCalledWith();
    expect(res.locals.auth).toEqual({type: 'apiKey', projectId: 'project-1'});
  });

  it('rejects an address outside the allowlist with IP_NOT_ALLOWED', async () => {
    vi.spyOn(IpAllowlistService, 'isRequestAllowed').mockResolvedValue(false);

    const {next} = await run('198.51.100.9');

    const error = next.mock.calls[0]![0] as unknown as IpNotAllowed;
    expect(error).toBeInstanceOf(IpNotAllowed);
    expect(error.code).toBe(403);
    expect(error.errorCode).toBe(ErrorCode.IP_NOT_ALLOWED);
  });
});
