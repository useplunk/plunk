/**
 * Starts a scheduled campaign when its time arrives.
 */

import {CampaignStatus} from '@plunk/db';
import type {ScheduledCampaignJobData} from '@plunk/types';
import type {Job} from 'bullmq';
import signale from 'signale';

import {prisma} from '../database/prisma.js';
import {CampaignService} from '../services/CampaignService.js';

import {defineJob} from './job.js';
import {scheduledQueue} from './queues.js';

export const scheduledCampaignJob = defineJob<ScheduledCampaignJobData>({
  queue: scheduledQueue,
  process: async (job: Job<ScheduledCampaignJobData>) => {
      const {campaignId} = job.data;

      signale.info(`[SCHEDULED-PROCESSOR] Processing scheduled campaign ${campaignId}`);

      const campaign = await prisma.campaign.findUnique({
        where: {id: campaignId},
        include: {
          project: {
            select: {disabled: true, id: true, name: true},
          },
        },
      });

      if (!campaign) {
        signale.warn(`[SCHEDULED-PROCESSOR] Campaign ${campaignId} not found, skipping`);
        return;
      }

      if (campaign.project.disabled) {
        signale.warn(
          `[SCHEDULED-PROCESSOR] Project ${campaign.projectId} (${campaign.project.name}) is disabled, cancelling campaign ${campaignId}`,
        );
        await prisma.campaign.update({
          where: {id: campaignId},
          data: {status: CampaignStatus.CANCELLED},
        });
        return;
      }

      // Verify campaign is still in SCHEDULED status
      if (campaign.status !== CampaignStatus.SCHEDULED) {
        signale.warn(
          `[SCHEDULED-PROCESSOR] Campaign ${campaignId} is not in SCHEDULED status (${campaign.status}), skipping`,
        );
        return;
      }

      await CampaignService.startSending(campaign.projectId, campaignId);

      signale.info(`[SCHEDULED-PROCESSOR] Started sending campaign ${campaignId}`);
    },
  settings: {concurrency: 2},
});
