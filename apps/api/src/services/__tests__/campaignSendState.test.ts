import {CampaignAudienceType, CampaignStatus} from '@plunk/db';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {CampaignService} from '../CampaignService';
import {QueueService} from '../QueueService';

const prisma = getPrismaClient();

/** How a campaign send starts, moves through its batches and ends, against a real database */
describe('campaign send state', () => {
  let projectId: string;

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
    vi.spyOn(QueueService, 'queueCampaignBatch').mockResolvedValue(undefined as never);
    vi.spyOn(QueueService, 'queueEmail').mockResolvedValue(undefined as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const sendingCampaign = (data: Record<string, unknown> = {}) =>
    factories
      .createCampaign({projectId, status: CampaignStatus.SENDING})
      .then(campaign => prisma.campaign.update({where: {id: campaign.id}, data}));

  const batch = (campaignId: string) => CampaignService.processBatch({campaignId, batchNumber: 1, limit: 500});

  it('sends each contact one email when a batch runs twice', async () => {
    await factories.createContacts(projectId, 3, {subscribed: true});
    const campaign = await sendingCampaign();

    await batch(campaign.id);
    await batch(campaign.id);

    expect(await prisma.email.count({where: {campaignId: campaign.id}})).toBe(3);
  });

  it('lets only one of two starts queue the first batch', async () => {
    await factories.createContacts(projectId, 2, {subscribed: true});
    const campaign = await factories.createCampaign({projectId});

    const results = await Promise.allSettled([
      CampaignService.startSending(projectId, campaign.id),
      CampaignService.startSending(projectId, campaign.id),
    ]);

    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(QueueService.queueCampaignBatch).toHaveBeenCalledTimes(1);
  });

  it('stops at the billing limit instead of walking the rest of the audience', async () => {
    await prisma.project.update({where: {id: projectId}, data: {billingLimitCampaigns: 2}});
    await factories.createContacts(projectId, 5, {subscribed: true});
    const campaign = await sendingCampaign();

    await batch(campaign.id);

    expect(await prisma.email.count({where: {campaignId: campaign.id}})).toBe(2);
    expect(QueueService.queueCampaignBatch).not.toHaveBeenCalled();
    expect((await prisma.campaign.findUniqueOrThrow({where: {id: campaign.id}})).totalRecipients).toBe(2);
  });

  it('keeps a marketing send to subscribed contacts when the segment filters on subscribed', async () => {
    await factories.createContact({projectId, subscribed: false});
    await factories.createContact({projectId, subscribed: true});
    const segment = await factories.createSegment(projectId, {
      filters: [{field: 'subscribed', operator: 'equals', value: false}],
    });
    const campaign = await sendingCampaign({audienceType: CampaignAudienceType.SEGMENT, segmentId: segment.id});

    await batch(campaign.id);

    expect(await prisma.email.count({where: {campaignId: campaign.id}})).toBe(0);
  });

  it('ends the send when its audience no longer resolves, instead of retrying forever', async () => {
    await factories.createContacts(projectId, 2, {subscribed: true});
    const campaign = await sendingCampaign({
      audienceType: CampaignAudienceType.FILTERED,
      audienceCondition: {
        logic: 'AND',
        groups: [{filters: [{field: 'segment.00000000-0000-0000-0000-000000000000', operator: 'memberOfSegment'}]}],
      },
    });

    await expect(batch(campaign.id)).resolves.toBeUndefined();

    const after = await prisma.campaign.findUniqueOrThrow({where: {id: campaign.id}});
    expect(after.status).not.toBe(CampaignStatus.SENDING);
    expect(QueueService.queueCampaignBatch).not.toHaveBeenCalled();
  });

  it('ends the send at the next batch once its project is halted for abuse', async () => {
    await factories.createContacts(projectId, 3, {subscribed: true});
    const campaign = await sendingCampaign();
    await prisma.project.update({where: {id: projectId}, data: {disabled: true, disabledReason: 'EMAIL_REPUTATION'}});

    await batch(campaign.id);

    expect(await prisma.email.count({where: {campaignId: campaign.id}})).toBe(0);
    expect(QueueService.queueCampaignBatch).not.toHaveBeenCalled();
  });

  it('keeps queuing through a billing pause, which holds sending but halts nothing', async () => {
    await factories.createContacts(projectId, 3, {subscribed: true});
    const campaign = await sendingCampaign();
    await prisma.project.update({where: {id: projectId}, data: {disabled: true, disabledReason: 'PAYMENT_FAILED'}});

    await batch(campaign.id);

    expect(await prisma.email.count({where: {campaignId: campaign.id}})).toBe(3);
  });

  it('sends a tracked dynamic segment to who matches now, not to its last stored membership', async () => {
    await factories.createContact({projectId, subscribed: true, data: {plan: 'pro'}});
    await factories.createContact({projectId, subscribed: true, data: {plan: 'free'}});
    // Never computed, so its member table is empty, as right after the segment was created
    const segment = await factories.createSegment(projectId, {
      filters: [{field: 'data.plan', operator: 'equals', value: 'pro'}],
      trackMembership: true,
    });
    const campaign = await sendingCampaign({audienceType: CampaignAudienceType.SEGMENT, segmentId: segment.id});

    await batch(campaign.id);

    expect(await prisma.email.count({where: {campaignId: campaign.id}})).toBe(1);
  });
});
