import {CampaignStatus} from '@plunk/db';
import type {Job} from 'bullmq';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {CampaignService} from '../../services/CampaignService.js';
import {scheduledCampaignJob} from '../scheduled-processor.js';
import {factories, getPrismaClient} from '../../../../../test/helpers';

const prisma = getPrismaClient();
const run = (campaignId: string) => scheduledCampaignJob.process({data: {campaignId}} as Job);

describe('scheduled campaign job', () => {
  beforeEach(() => {
    vi.spyOn(CampaignService, 'startSending').mockResolvedValue(undefined as never);
  });

  it('starts a campaign whose time has come', async () => {
    const project = await factories.createProject();
    const campaign = await factories.createCampaign({projectId: project.id, status: CampaignStatus.SCHEDULED});

    await run(campaign.id);

    expect(CampaignService.startSending).toHaveBeenCalledWith(project.id, campaign.id);
  });

  it('cancels instead of sending when the project is disabled', async () => {
    const project = await factories.createProject();
    await prisma.project.update({where: {id: project.id}, data: {disabled: true}});
    const campaign = await factories.createCampaign({projectId: project.id, status: CampaignStatus.SCHEDULED});

    await run(campaign.id);

    expect(CampaignService.startSending).not.toHaveBeenCalled();
    expect((await prisma.campaign.findUniqueOrThrow({where: {id: campaign.id}})).status).toBe(CampaignStatus.CANCELLED);
  });

  it('leaves a campaign that is no longer scheduled alone', async () => {
    const project = await factories.createProject();
    const campaign = await factories.createCampaign({projectId: project.id, status: CampaignStatus.DRAFT});

    await run(campaign.id);

    expect(CampaignService.startSending).not.toHaveBeenCalled();
    expect((await prisma.campaign.findUniqueOrThrow({where: {id: campaign.id}})).status).toBe(CampaignStatus.DRAFT);
  });
});
