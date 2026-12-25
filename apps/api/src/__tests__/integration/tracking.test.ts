import {CampaignStatus, EmailSourceType, TemplateType, TrackingMode} from '@plunk/db';
import {ActionSchemas, CampaignSchemas, TemplateSchemas} from '@plunk/shared';
import type {SendEmailResult} from '@plunk/types';
import type {NextFunction, Request, Response} from 'express';
import {beforeEach, describe, expect, it, vi, type Mock} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {Actions} from '../../controllers/Actions.js';
import {processEmailJob} from '../../jobs/email-processor.js';
import {CampaignService} from '../../services/CampaignService.js';
import {EmailService} from '../../services/EmailService.js';
import {sendRaw} from '../../services/SESService.js';

vi.mock('../../services/SESService.js', () => ({
  sendRaw: vi.fn(async ({tracking}: {tracking: boolean}) => ({
    messageId: `ses-${Math.random()}`,
    tracked: tracking,
  })),
  getSendingQuota: vi.fn(async () => null),
}));

const prisma = getPrismaClient();

let projectId: string;
let from: string;

/** Call POST /v1/send's handler the way Express would, resolving with its body or its error */
function send(body: Record<string, unknown>): Promise<{emails: SendEmailResult[]}> {
  return new Promise((resolve, reject) => {
    const res = {
      locals: {auth: {type: 'apiKey', projectId}},
      status: () => res,
      json: (payload: {data: {emails: SendEmailResult[]}}) => resolve(payload.data),
    } as unknown as Response;
    const next = ((error?: unknown) => reject(error)) as NextFunction;

    void new Actions().send({body} as Request, res, next);
  });
}

/** The `tracking` flag the processor handed to SES for the last email it sent */
function sentWithTracking(): boolean | undefined {
  const calls = (sendRaw as Mock).mock.calls;
  return (calls.at(-1)?.[0] as {tracking?: boolean} | undefined)?.tracking;
}

async function useProject(tracking: TrackingMode) {
  const {project} = await factories.createUserWithProject({}, {tracking});
  projectId = project.id;

  const domain = `p${project.id.slice(0, 8)}.plunk.test`;
  await factories.createDomain({projectId, domain});
  from = `hello@${domain}`;
}

/**
 * Per-template, per-campaign and per-send tracking overrides, end to end: POST /v1/send and the
 * email processor against a real database. Only SES is mocked, so the assertions read the
 * `tracking` flag the processor would have handed it.
 */
describe('Tracking overrides', () => {
  beforeEach(() => {
    (sendRaw as Mock).mockClear();
  });

  describe('templates', () => {
    it('sends without tracking when the template turns it off, on a tracked project', async () => {
      await useProject(TrackingMode.ENABLED);
      const template = await factories.createTemplate({
        projectId,
        from,
        type: TemplateType.TRANSACTIONAL,
        tracking: false,
      });

      const {emails} = await send({to: 'ana@acme.test', template: template.id});
      await processEmailJob(emails[0]!.email!);

      expect(sentWithTracking()).toBe(false);
    });

    it('tracks when the template turns it on, on an untracked project', async () => {
      await useProject(TrackingMode.DISABLED);
      const template = await factories.createTemplate({
        projectId,
        from,
        type: TemplateType.TRANSACTIONAL,
        tracking: true,
      });

      const {emails} = await send({to: 'ana@acme.test', template: template.id});
      await processEmailJob(emails[0]!.email!);

      expect(sentWithTracking()).toBe(true);
    });

    it("follows the project's mode when the template has no setting", async () => {
      await useProject(TrackingMode.MARKETING_ONLY);
      const template = await factories.createTemplate({projectId, from, type: TemplateType.TRANSACTIONAL});

      const {emails} = await send({to: 'ana@acme.test', template: template.id});
      await processEmailJob(emails[0]!.email!);

      // Marketing only leaves transactional templates untracked
      expect(sentWithTracking()).toBe(false);
    });

    it.each([
      [TemplateType.MARKETING, true],
      [TemplateType.TRANSACTIONAL, false],
      [TemplateType.HEADLESS, false],
    ])('goes by the template type on a marketing-only project: %s through /v1/send', async (type, tracked) => {
      await useProject(TrackingMode.MARKETING_ONLY);
      const template = await factories.createTemplate({projectId, from, type});
      await factories.createContact({projectId, email: 'ana@acme.test', subscribed: true});

      const {emails} = await send({to: 'ana@acme.test', template: template.id});
      await processEmailJob(emails[0]!.email!);

      expect(sentWithTracking()).toBe(tracked);
    });

    it('applies to workflow emails sent with the template', async () => {
      await useProject(TrackingMode.ENABLED);
      const template = await factories.createTemplate({projectId, from, tracking: false});
      const contact = await factories.createContact({projectId});
      const email = await factories.createEmail({
        projectId,
        contactId: contact.id,
        from,
        templateId: template.id,
        sourceType: EmailSourceType.WORKFLOW,
      });

      await processEmailJob(email.id);

      expect(sentWithTracking()).toBe(false);
    });
  });

  describe('POST /v1/send', () => {
    it("stores the send's tracking field on the email", async () => {
      await useProject(TrackingMode.ENABLED);

      const {emails} = await send({to: 'ana@acme.test', subject: 'Invoice', body: '<p>Hi</p>', from, tracking: false});

      const email = await prisma.email.findUniqueOrThrow({where: {id: emails[0]!.email!}});
      expect(email.trackingOverride).toBe(false);
    });

    it("beats the template's setting", async () => {
      await useProject(TrackingMode.ENABLED);
      const template = await factories.createTemplate({
        projectId,
        from,
        type: TemplateType.TRANSACTIONAL,
        tracking: false,
      });

      const {emails} = await send({to: 'ana@acme.test', template: template.id, tracking: true});
      await processEmailJob(emails[0]!.email!);

      expect(sentWithTracking()).toBe(true);
    });

    it("beats the project's mode on an inline send", async () => {
      await useProject(TrackingMode.ENABLED);

      const {emails} = await send({to: 'ana@acme.test', subject: 'Invoice', body: '<p>Hi</p>', from, tracking: false});
      await processEmailJob(emails[0]!.email!);

      expect(sentWithTracking()).toBe(false);
    });

    it('leaves the email without an override when the field is omitted', async () => {
      await useProject(TrackingMode.ENABLED);

      const {emails} = await send({to: 'ana@acme.test', subject: 'Invoice', body: '<p>Hi</p>', from});

      const email = await prisma.email.findUniqueOrThrow({where: {id: emails[0]!.email!}});
      expect(email.trackingOverride).toBeNull();
    });

    it('leaves inline content untracked on a marketing-only project', async () => {
      await useProject(TrackingMode.MARKETING_ONLY);

      const {emails} = await send({to: 'ana@acme.test', subject: 'Invoice', body: '<p>Hi</p>', from});
      await processEmailJob(emails[0]!.email!);

      expect(sentWithTracking()).toBe(false);
    });
  });

  describe('recording the outcome', () => {
    it('stays null until the email is sent, then keeps what happened when the setting changes', async () => {
      await useProject(TrackingMode.DISABLED);
      const {emails} = await send({to: 'ana@acme.test', subject: 'Invoice', body: '<p>Hi</p>', from});
      const id = emails[0]!.email!;
      const tracked = async () => (await prisma.email.findUniqueOrThrow({where: {id}})).tracked;

      expect(await tracked()).toBeNull();

      await processEmailJob(id);
      expect(await tracked()).toBe(false);

      await prisma.project.update({where: {id: projectId}, data: {tracking: TrackingMode.ENABLED}});
      expect(await tracked()).toBe(false);
    });

    it('counts a campaign whose setting changed halfway by what each email got', async () => {
      await useProject(TrackingMode.ENABLED);
      const campaign = await factories.createCampaign({
        projectId,
        from,
        status: CampaignStatus.SENDING,
        totalRecipients: 3,
      });
      const emails = [];
      for (let i = 0; i < 3; i++) {
        const contact = await factories.createContact({projectId});
        emails.push(await factories.createEmail({projectId, contactId: contact.id, from, campaignId: campaign.id}));
      }

      await processEmailJob(emails[0]!.id);
      await prisma.campaign.update({where: {id: campaign.id}, data: {tracking: false}});
      await processEmailJob(emails[1]!.id);

      // Still sending: the counts come from the live progress
      expect(await CampaignService.getStats(projectId, campaign.id)).toMatchObject({sentCount: 2, untrackedCount: 1});

      await processEmailJob(emails[2]!.id);

      const finished = await prisma.campaign.findUniqueOrThrow({where: {id: campaign.id}});
      expect(finished).toMatchObject({status: CampaignStatus.SENT, sentCount: 3, untrackedCount: 2});
      expect(await CampaignService.getStats(projectId, campaign.id)).toMatchObject({sentCount: 3, untrackedCount: 2});
    });
  });

  describe('campaigns', () => {
    async function sendCampaignEmail(tracking: boolean | null, type: TemplateType = TemplateType.MARKETING) {
      const campaign = await factories.createCampaign({
        projectId,
        from,
        status: CampaignStatus.SENDING,
        tracking,
        type,
      });
      const contact = await factories.createContact({projectId});
      const email = await factories.createEmail({projectId, contactId: contact.id, from, campaignId: campaign.id});

      await processEmailJob(email.id);
    }

    it('sends without tracking when the campaign turns it off', async () => {
      await useProject(TrackingMode.ENABLED);
      await sendCampaignEmail(false);

      expect(sentWithTracking()).toBe(false);
    });

    it('tracks when the campaign turns it on, on an untracked project', async () => {
      await useProject(TrackingMode.DISABLED);
      await sendCampaignEmail(true);

      expect(sentWithTracking()).toBe(true);
    });

    it("follows the project's mode when the campaign has no setting", async () => {
      await useProject(TrackingMode.DISABLED);
      await sendCampaignEmail(null);

      expect(sentWithTracking()).toBe(false);
    });

    it.each([
      [TemplateType.MARKETING, true],
      [TemplateType.TRANSACTIONAL, false],
      [TemplateType.HEADLESS, false],
    ])('goes by the campaign type on a marketing-only project: %s', async (type, tracked) => {
      await useProject(TrackingMode.MARKETING_ONLY);
      await sendCampaignEmail(null, type);

      expect(sentWithTracking()).toBe(tracked);
    });
  });

  describe('resolveTracking', () => {
    const base = {trackingMode: TrackingMode.ENABLED};
    const untracked = {type: TemplateType.MARKETING, tracking: false};
    const unset = {type: TemplateType.MARKETING, tracking: null};

    it('lets the most specific setting win', () => {
      expect(EmailService.resolveTracking({...base, emailOverride: true, source: untracked})).toBe(true);
      expect(EmailService.resolveTracking({...base, emailOverride: null, source: untracked})).toBe(false);
    });

    it("falls back to the project's mode when nothing overrides it", () => {
      expect(EmailService.resolveTracking({...base, emailOverride: null, source: unset})).toBe(true);
      expect(EmailService.resolveTracking({trackingMode: TrackingMode.DISABLED, source: unset})).toBe(false);
      expect(EmailService.resolveTracking({trackingMode: TrackingMode.MARKETING_ONLY, source: unset})).toBe(true);
      expect(EmailService.resolveTracking({trackingMode: TrackingMode.MARKETING_ONLY, source: null})).toBe(false);
    });
  });

  describe('validation', () => {
    it('accepts a boolean tracking field on POST /v1/send and rejects anything else', () => {
      const body = {to: 'ana@acme.test', subject: 'Hi', body: '<p>Hi</p>'};

      expect(ActionSchemas.send.parse({...body, tracking: false}).tracking).toBe(false);
      expect(ActionSchemas.send.parse(body).tracking).toBeUndefined();
      expect(ActionSchemas.send.safeParse({...body, tracking: 'false'}).success).toBe(false);
    });

    it('accepts true, false and null on templates and campaigns', () => {
      for (const schema of [TemplateSchemas.update, CampaignSchemas.update]) {
        expect(schema.parse({tracking: null}).tracking).toBeNull();
        expect(schema.parse({tracking: true}).tracking).toBe(true);
        expect(schema.parse({}).tracking).toBeUndefined();
        expect(schema.safeParse({tracking: 'off'}).success).toBe(false);
      }
    });
  });
});
