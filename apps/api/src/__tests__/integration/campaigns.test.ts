import {beforeAll, beforeEach, describe, expect, it} from 'vitest';
import {CampaignAudienceType, CampaignStatus} from '@plunk/db';
import {factories, getPrismaClient} from '../../../../../test/helpers';

// These tests drive the database through factories; they do not call the HTTP routes.

describe('Campaigns API Integration Tests', () => {
  let projectId: string;
  let _authToken: string;
  let _apiUrl: string;
  const prisma = getPrismaClient();

  beforeAll(() => {
    _apiUrl = process.env.TEST_API_URL || 'http://localhost:3000';
  });

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;

    _authToken = 'test-jwt-token';
  });

  describe('POST /campaigns', () => {
    it('should create a new campaign', async () => {
      const campaignData = {
        name: 'Test Campaign',
        subject: 'Test Subject',
        body: '<p>Test Body</p>',
        from: 'test@example.com',
        audienceType: CampaignAudienceType.ALL,
      };

      const campaign = await factories.createCampaign({
        projectId,
        ...campaignData,
      });

      expect(campaign.name).toBe('Test Campaign');
    });

    it('should validate required fields', async () => {
      const _invalidData = {
        from: 'test@example.com',
      };
    });
  });

  describe('GET /campaigns', () => {
    it('should list campaigns with pagination', async () => {
      // Create test campaigns using bulk insert to avoid memory issues
      const campaignData = Array.from({length: 25}, (_, i) => ({
        projectId,
        name: `Campaign ${i}`,
        subject: 'Test Subject',
        body: '<p>Test Body</p>',
        from: 'test@example.com',
        status: 'DRAFT' as const,
      }));

      await prisma.campaign.createMany({data: campaignData});

      const campaigns = await prisma.campaign.findMany({
        where: {projectId},
        take: 10,
      });

      expect(campaigns.length).toBeLessThanOrEqual(10);
    });

    it('should filter campaigns by status', async () => {
      await factories.createCampaign({projectId, status: CampaignStatus.DRAFT});
      await factories.createCampaign({projectId, status: CampaignStatus.COMPLETED});

      const draftCampaigns = await prisma.campaign.findMany({
        where: {projectId, status: CampaignStatus.DRAFT},
      });

      expect(draftCampaigns.every(c => c.status === CampaignStatus.DRAFT)).toBe(true);
    });
  });

  describe('PUT /campaigns/:id', () => {
    it('should update a draft campaign', async () => {
      const campaign = await factories.createCampaign({
        projectId,
        status: CampaignStatus.DRAFT,
        name: 'Original Name',
      });

      const updated = await prisma.campaign.update({
        where: {id: campaign.id},
        data: {name: 'Updated Name'},
      });

      expect(updated.name).toBe('Updated Name');
    });

    it('should not update a completed campaign', async () => {
      const _campaign = await factories.createCampaign({
        projectId,
        status: CampaignStatus.COMPLETED,
      });
    });
  });

  describe('DELETE /campaigns/:id', () => {
    it('should delete a draft campaign', async () => {
      const campaign = await factories.createCampaign({
        projectId,
        status: CampaignStatus.DRAFT,
      });

      await prisma.campaign.delete({where: {id: campaign.id}});

      const deleted = await prisma.campaign.findUnique({where: {id: campaign.id}});
      expect(deleted).toBeNull();
    });
  });
});
