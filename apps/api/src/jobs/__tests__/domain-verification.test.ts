import type {Job} from 'bullmq';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {MembershipService} from '../../services/MembershipService.js';
import * as SESService from '../../services/SESService.js';
import {domainVerificationJob} from '../domain-verification.js';
import {factories, getPrismaClient} from '../../../../../test/helpers';

describe('domain verification sweep', () => {
  const prisma = getPrismaClient();

  beforeEach(() => {
    vi.spyOn(SESService, 'disableFeedbackForwarding').mockResolvedValue(undefined);
    vi.spyOn(SESService, 'verifyDomain').mockResolvedValue([]);
    vi.spyOn(MembershipService, 'emailMembers').mockResolvedValue(undefined);
  });

  it('checks every domain once, across more than one SES batch', async () => {
    const project = await factories.createProject();
    for (let i = 0; i < 205; i++) {
      await factories.createDomain({projectId: project.id, domain: `sweep-${i}.test`, verified: false});
    }
    const lookedUpAt: number[] = [];
    const batches: string[][] = [];
    // At the SES client, so getIdentities really waits for its turn
    vi.spyOn(SESService.ses, 'getIdentityVerificationAttributes').mockImplementation(async ({Identities = []}) => {
      lookedUpAt.push(Date.now());
      batches.push(Identities);
      return {VerificationAttributes: Object.fromEntries(Identities.map(d => [d, {VerificationStatus: 'Success'}]))};
    });

    await domainVerificationJob.process({} as Job);

    const seen = batches.flat();
    expect(seen).toHaveLength(205);
    expect(new Set(seen).size).toBe(205);
    expect(batches.every(domains => domains.length <= 100)).toBe(true);
    // SES allows one lookup per second
    expect(lookedUpAt.slice(1).every((at, i) => at - lookedUpAt[i]! >= 1000)).toBe(true);
    expect(await prisma.domain.count({where: {projectId: project.id, verified: true}})).toBe(205);
  });

  it('keeps going when one domain fails, and restarts a failed verification', async () => {
    const project = await factories.createProject();
    await factories.createDomain({projectId: project.id, domain: 'broken.test', verified: true});
    await factories.createDomain({projectId: project.id, domain: 'fine.test', verified: false});
    vi.spyOn(SESService, 'getIdentities').mockResolvedValue([
      {domain: 'broken.test', status: 'Failed'},
      {domain: 'fine.test', status: 'Success'},
    ]);
    vi.mocked(MembershipService.emailMembers).mockRejectedValueOnce(new Error('mail down'));

    await domainVerificationJob.process({} as Job);

    expect(SESService.verifyDomain).toHaveBeenCalledWith('broken.test');
    const domains = await prisma.domain.findMany({where: {projectId: project.id}, orderBy: {domain: 'asc'}});
    expect(domains.map(d => [d.domain, d.verified])).toEqual([
      ['broken.test', false],
      ['fine.test', true],
    ]);
  });
});
