import {CampaignStatus, WorkflowStepType} from '@plunk/db';
import {beforeEach, describe, expect, it} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {ErrorCode, HttpException} from '../../exceptions/index.js';
import {CampaignService} from '../CampaignService.js';
import {DomainService} from '../DomainService.js';
import {EmailService} from '../EmailService.js';
import {TemplateService} from '../TemplateService.js';
import {WorkflowService} from '../WorkflowService.js';

async function refusal(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise;
  } catch (error) {
    return error as HttpException;
  }
  throw new Error('expected a refusal');
}

describe('API key sending-domain limits', () => {
  const prisma = getPrismaClient();
  let projectId: string;
  let allowedId: string;
  let otherId: string;

  beforeEach(async () => {
    const project = await factories.createProject();
    projectId = project.id;
    allowedId = (await factories.createDomain({projectId, domain: 'allowed.com', verified: true})).id;
    otherId = (await factories.createDomain({projectId, domain: 'other.com', verified: true})).id;
  });

  it('allows a sender on a listed domain', async () => {
    const domain = await DomainService.verifyEmailDomain('hi@allowed.com', projectId, {domainIds: [allowedId]});
    expect(domain.id).toBe(allowedId);
  });

  it('refuses another verified domain of the project, naming the allowed ones', async () => {
    const error = await refusal(DomainService.verifyEmailDomain('hi@other.com', projectId, {domainIds: [allowedId]}));
    expect(error.code).toBe(403);
    expect(error.errorCode).toBe(ErrorCode.API_KEY_DOMAIN_NOT_ALLOWED);
    expect(error.message).toBe('This API key can only send from: allowed.com.');
  });

  it('refuses everything once the last allowed domain is gone', async () => {
    const error = await refusal(DomainService.verifyEmailDomain('hi@allowed.com', projectId, {domainIds: []}));
    expect(error.errorCode).toBe(ErrorCode.API_KEY_DOMAIN_NOT_ALLOWED);
    expect(error.message).toContain('cannot send from any domain');
  });

  it('keeps unrestricted callers on the existing checks', async () => {
    await expect(DomainService.verifyEmailDomain('hi@other.com', projectId, null)).resolves.toMatchObject({
      id: otherId,
    });
  });

  it("does not use another project's record of the same domain", async () => {
    const elsewhere = await factories.createProject();
    await factories.createDomain({projectId: elsewhere.id, domain: 'shared.com', verified: true});
    await factories.createDomain({projectId, domain: 'shared.com', verified: false});

    await expect(DomainService.verifyEmailDomain('hi@shared.com', projectId)).rejects.toThrow(/not verified/);
  });

  describe('campaign send', () => {
    let campaignId: string;

    beforeEach(async () => {
      await factories.createContact({projectId});
      const campaign = await factories.createCampaign({projectId, from: 'news@other.com', status: CampaignStatus.DRAFT});
      campaignId = campaign.id;
    });

    it('refuses a key whose limit excludes the campaign sender', async () => {
      const error = await refusal(
        CampaignService.send(projectId, campaignId, undefined, {apiKeyId: 'k', domainRestriction: {domainIds: [allowedId]}}),
      );
      expect(error.errorCode).toBe(ErrorCode.API_KEY_DOMAIN_NOT_ALLOWED);
      const campaign = await prisma.campaign.findUnique({where: {id: campaignId}});
      expect(campaign?.status).toBe(CampaignStatus.DRAFT);
    });

    it('records the key that scheduled it', async () => {
      const apiKey = await factories.createApiKey({projectId});
      await CampaignService.send(projectId, campaignId, new Date(Date.now() + 3_600_000), {apiKeyId: apiKey.id});
      const campaign = await prisma.campaign.findUnique({where: {id: campaignId}});
      expect(campaign?.sentByApiKeyId).toBe(apiKey.id);
    });

    it('refuses a sender whose domain is not verified, for dashboard sends too', async () => {
      await prisma.domain.update({where: {id: otherId}, data: {verified: false}});
      await expect(CampaignService.send(projectId, campaignId)).rejects.toThrow(/not verified/);
    });
  });

  it('refuses duplicating a campaign or template that sends from outside the limit', async () => {
    const campaign = await factories.createCampaign({projectId, from: 'news@other.com'});
    const template = await factories.createTemplate({projectId, from: 'hi@other.com'});
    const limit = {domainIds: [allowedId]};

    expect((await refusal(CampaignService.duplicate(projectId, campaign.id, limit))).errorCode).toBe(
      ErrorCode.API_KEY_DOMAIN_NOT_ALLOWED,
    );
    expect((await refusal(TemplateService.duplicate(projectId, template.id, limit))).errorCode).toBe(
      ErrorCode.API_KEY_DOMAIN_NOT_ALLOWED,
    );
    // Dashboard duplicates are unchanged
    await expect(TemplateService.duplicate(projectId, template.id)).resolves.toBeDefined();
  });

  describe('workflows', () => {
    it('refuses an email step whose template sends from outside the limit', async () => {
      const workflow = await factories.createWorkflow({projectId});
      const template = await factories.createTemplate({projectId, from: 'hi@other.com'});

      const error = await refusal(
        WorkflowService.addStep(
          projectId,
          workflow.id,
          {
            type: WorkflowStepType.SEND_EMAIL,
            name: 'Send',
            position: {x: 0, y: 0},
            config: {templateId: template.id},
            templateId: template.id,
          },
          {domainIds: [allowedId]},
        ),
      );
      expect(error.errorCode).toBe(ErrorCode.API_KEY_DOMAIN_NOT_ALLOWED);
    });

    it('refuses enabling or duplicating a workflow with such a step', async () => {
      const workflow = await factories.createWorkflow({projectId, enabled: false});
      const template = await factories.createTemplate({projectId, from: 'hi@other.com'});
      await factories.createWorkflowStep({workflowId: workflow.id, type: WorkflowStepType.SEND_EMAIL, templateId: template.id});
      const limit = {domainIds: [allowedId]};

      expect((await refusal(WorkflowService.update(projectId, workflow.id, {enabled: true}, limit))).errorCode).toBe(
        ErrorCode.API_KEY_DOMAIN_NOT_ALLOWED,
      );
      expect((await refusal(WorkflowService.duplicate(projectId, workflow.id, limit))).errorCode).toBe(
        ErrorCode.API_KEY_DOMAIN_NOT_ALLOWED,
      );
    });
  });

  it('records the key on a transactional email', async () => {
    const apiKey = await factories.createApiKey({projectId});
    const contact = await factories.createContact({projectId});

    const email = await EmailService.enqueue({
      kind: 'transactional',
      projectId,
      contactId: contact.id,
      subject: 'Hi',
      body: '<p>Hi</p>',
      from: 'hi@allowed.com',
      apiKeyId: apiKey.id,
    });

    expect(email.apiKeyId).toBe(apiKey.id);
  });
});
