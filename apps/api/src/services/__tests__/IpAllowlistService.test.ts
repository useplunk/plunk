import {beforeEach, describe, expect, it, vi} from 'vitest';

import {IpAllowlistService} from '../IpAllowlistService.js';

describe('IpAllowlistService.isRequestAllowed', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('allows everything while enforcement is off, even with no entries', async () => {
    vi.spyOn(IpAllowlistService, 'config').mockResolvedValue({enabled: false, cidrs: []});

    await expect(IpAllowlistService.isRequestAllowed('project-1', '203.0.113.7')).resolves.toBe(true);
  });

  it('fails closed when enforcement is on and the list is empty', async () => {
    vi.spyOn(IpAllowlistService, 'config').mockResolvedValue({enabled: true, cidrs: []});

    await expect(IpAllowlistService.isRequestAllowed('project-1', '203.0.113.7')).resolves.toBe(false);
  });

  it('allows an address inside a configured range', async () => {
    vi.spyOn(IpAllowlistService, 'config').mockResolvedValue({enabled: true, cidrs: ['203.0.113.0/24']});

    await expect(IpAllowlistService.isRequestAllowed('project-1', '203.0.113.7')).resolves.toBe(true);
  });

  it('rejects an address outside the configured ranges', async () => {
    vi.spyOn(IpAllowlistService, 'config').mockResolvedValue({enabled: true, cidrs: ['203.0.113.0/24']});

    await expect(IpAllowlistService.isRequestAllowed('project-1', '198.51.100.7')).resolves.toBe(false);
  });

  it('rejects a missing client address while enforcement is on', async () => {
    vi.spyOn(IpAllowlistService, 'config').mockResolvedValue({enabled: true, cidrs: ['0.0.0.0/0']});

    await expect(IpAllowlistService.isRequestAllowed('project-1', undefined)).resolves.toBe(false);
  });
});
