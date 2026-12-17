import {EmailSourceType, EmailStatus} from '@plunk/db';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {BillingLimitService} from '../../services/BillingLimitService.js';
import {EventService} from '../../services/EventService.js';
import {SecurityService} from '../../services/SecurityService.js';
import {sendRaw} from '../../services/SESService.js';
import {failInterruptedSends, INTERRUPTED_SEND_MS, processEmailJob} from '../email-processor.js';

vi.mock('../../services/SESService.js', () => ({
  sendRaw: vi.fn(async () => ({messageId: `ses-${Math.random()}`})),
  getSendingQuota: vi.fn(async () => null),
}));

const prisma = getPrismaClient();

/**
 * How an email moves through the send worker against a real database, with only SES mocked:
 * what it ends as when a step fails, and what it costs.
 */
describe('email send states', () => {
  let projectId: string;
  let contactId: string;

  beforeEach(async () => {
    vi.mocked(sendRaw).mockClear();
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
    contactId = (await factories.createContact({projectId})).id;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const createEmail = (data: Record<string, unknown> = {}) =>
    prisma.email.create({
      data: {
        projectId,
        contactId,
        subject: 'Hi',
        body: '<p>Hi</p>',
        from: 'hello@acme.test',
        sourceType: EmailSourceType.TRANSACTIONAL,
        status: EmailStatus.PENDING,
        ...data,
      },
    });

  it('stays SENT when something after the send fails', async () => {
    vi.spyOn(EventService, 'trackEvent').mockRejectedValue(new Error('Redis down'));
    const email = await createEmail();

    await expect(processEmailJob(email.id)).resolves.toBeUndefined();

    const stored = await prisma.email.findUniqueOrThrow({where: {id: email.id}});
    expect(stored.status).toBe(EmailStatus.SENT);
    expect(stored.messageId).toMatch(/^ses-/);
    expect(stored.error).toBeNull();
  });

  it('keeps the policy message and sends nothing when the phishing check disables the project', async () => {
    vi.spyOn(SecurityService, 'checkEmailContent').mockResolvedValue({
      category: 'phishing',
      confidence: 99,
      shouldDisable: true,
      finding: 'test',
    });
    vi.spyOn(SecurityService, 'disableProjectForPhishing').mockResolvedValue(undefined as never);
    const email = await createEmail();

    await processEmailJob(email.id);

    const stored = await prisma.email.findUniqueOrThrow({where: {id: email.id}});
    expect(stored.status).toBe(EmailStatus.FAILED);
    expect(stored.error).toBe('This email could not be sent. The project has been disabled. Please contact support.');
    expect(sendRaw).not.toHaveBeenCalled();
  });

  it('fails a send left SENDING by a crash, and leaves one in flight alone', async () => {
    const stuck = await createEmail({status: EmailStatus.SENDING});
    const inFlight = await createEmail({status: EmailStatus.SENDING});
    await prisma.$executeRaw`UPDATE emails SET "updatedAt" = ${new Date(Date.now() - INTERRUPTED_SEND_MS - 60_000)} WHERE id = ${stuck.id}`;

    expect(await failInterruptedSends()).toBe(1);

    const [stuckAfter, inFlightAfter] = await Promise.all([
      prisma.email.findUniqueOrThrow({where: {id: stuck.id}}),
      prisma.email.findUniqueOrThrow({where: {id: inFlight.id}}),
    ]);
    expect(stuckAfter.status).toBe(EmailStatus.FAILED);
    expect(stuckAfter.error).toContain('interrupted');
    expect(inFlightAfter.status).toBe(EmailStatus.SENDING);
  });

  it('does not send an email another run already claimed', async () => {
    const email = await createEmail({status: EmailStatus.SENDING});

    await processEmailJob(email.id);

    expect(sendRaw).not.toHaveBeenCalled();
  });

  it('refuses a stored header value that would inject a header', async () => {
    const email = await createEmail({headers: {'X-Note': 'a\r\nBcc: someone@example.com'}});

    await expect(processEmailJob(email.id)).rejects.toThrow('line breaks');

    const stored = await prisma.email.findUniqueOrThrow({where: {id: email.id}});
    expect(stored.status).toBe(EmailStatus.FAILED);
    expect(sendRaw).not.toHaveBeenCalled();
  });

  it('counts an email with attachments as two, as Stripe is charged', async () => {
    await createEmail({attachments: [{filename: 'a.txt', content: 'aGk=', contentType: 'text/plain'}]});
    await createEmail();

    expect(await BillingLimitService.getUsage(projectId, EmailSourceType.TRANSACTIONAL)).toBe(3);
    expect(await BillingLimitService.getTotalUsage(projectId)).toBe(3);
  });
});
