import {beforeEach, describe, expect, it} from 'vitest';

import {DeliverabilityService} from '../DeliverabilityService';
import {factories, getPrismaClient} from '../../../../../test/helpers';

describe('DeliverabilityService', () => {
  const prisma = getPrismaClient();
  let projectId: string;

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
  });

  async function contact(email?: string, subscribed = true) {
    return factories.createContact({projectId, email, subscribed});
  }

  async function bounce(contactId: string, data: Record<string, unknown>) {
    await prisma.event.create({data: {projectId, contactId, name: 'email.bounce', data}});
  }

  const transient = (diagnosticCode: string, bounceSubType = 'General') => ({
    bounceType: 'Transient',
    bounceSubType,
    diagnosticCode,
    subject: 'Welcome',
  });

  it('sorts responses into causes from the subtype and the server response', async () => {
    const {id} = await contact();
    const cases: [Record<string, unknown>, string][] = [
      [transient('smtp; 550 MFE: Message detected as spam', 'ContentRejected'), 'spam'],
      [transient("550-5.7.40 the From: header isn't aligned with either the authenticated SPF or DKIM"), 'authentication'],
      [transient('550-sender domain blocked at hostpoint dbl'), 'blocklisted'],
      [transient('554 4.4.7 Message expired: unable to deliver in 840 minutes.<421-4.7.28 Gmail has detected an unusual rate'), 'rate_limited'],
      [transient('550 4.4.7 Message expired: unable to deliver in 840 minutes.<421 4.4.1 Unable to connect>'), 'unreachable'],
      [transient('554 4.4.7 Message expired: unable to deliver in 840 minutes.<454 4.7.1 Relay access denied>'), 'recipient_policy'],
      [transient('552 5.2.2 user is over quota', 'MailboxFull'), 'mailbox_full'],
      [transient('550 5.1.1 Unauthorized sender'), 'recipient_policy'],
      [{bounceType: 'Permanent', bounceSubType: 'General', diagnosticCode: 'smtp; 550 5.1.1 user not found'}, 'invalid_address'],
      [{bounceType: 'Permanent', bounceSubType: 'OnAccountSuppressionList', suppressedByProvider: true}, 'suppressed'],
      [transient(''), 'other'],
    ];
    for (const [data] of cases) await bounce(id, data);

    const insights = await DeliverabilityService.getInsights(projectId);

    const counts = Object.fromEntries(insights.issues.map(issue => [issue.cause, issue.count]));
    const expected: Record<string, number> = {};
    for (const [, cause] of cases) expected[cause] = (expected[cause] ?? 0) + 1;
    expect(counts).toEqual(expected);
  });

  it('names the campaign or template behind each issue and falls back to the subject', async () => {
    const {id} = await contact('someone@gmail.com');
    const template = await factories.createTemplate({projectId, name: 'Password reset'});
    const spam = (extra: Record<string, unknown>) => ({...transient('550 spam', 'ContentRejected'), ...extra});

    await bounce(id, spam({templateId: template.id}));
    await bounce(id, spam({templateId: template.id}));
    await bounce(id, spam({subject: 'Your invoice'}));
    await prisma.event.create({
      data: {projectId, contactId: id, name: 'email.complaint', data: {userAgent: 'Yahoo!-Mail-Feedback/2.0', subject: 'Hi'}},
    });

    const insights = await DeliverabilityService.getInsights(projectId);
    const spamIssue = insights.issues.find(issue => issue.cause === 'spam')!;
    const complaint = insights.issues.find(issue => issue.cause === 'complaint')!;

    expect(spamIssue.sources).toEqual([
      {type: 'template', id: template.id, name: 'Password reset', count: 2},
      {type: 'subject', id: null, name: 'Your invoice', count: 1},
    ]);
    expect(spamIssue.providers).toEqual([{name: 'Google', count: 3}]);
    expect(spamIssue.example).toBe('550 spam');
    expect(complaint.providers).toEqual([{name: 'Yahoo', count: 1}]);
    expect(complaint.example).toBeNull();
  });

  it('counts sent emails as the denominator and ignores inbound mail', async () => {
    const {id} = await contact();
    for (const sourceType of ['TRANSACTIONAL', 'CAMPAIGN', 'INBOUND'] as const) {
      await prisma.email.create({
        data: {projectId, contactId: id, subject: 's', body: 'b', from: 'a@b.com', sourceType},
      });
    }

    const insights = await DeliverabilityService.getInsights(projectId);

    expect(insights.sent).toBe(2);
    expect(insights.windowDays).toBe(30);
    expect(insights.issues).toEqual([]);
  });

  it('unsubscribes only subscribed contacts that keep bouncing for a full mailbox or dead domain', async () => {
    const repeating = await contact();
    const twice = await contact();
    const spamOnly = await contact();
    const alreadyOut = await contact(undefined, false);

    for (let i = 0; i < 3; i++) {
      await bounce(repeating.id, transient('552 5.2.2 mailbox full', 'MailboxFull'));
      await bounce(spamOnly.id, transient('550 spam', 'ContentRejected'));
      await bounce(alreadyOut.id, transient('550 5.4.4 Invalid domain'));
    }
    await bounce(twice.id, transient('550 5.4.4 Invalid domain'));
    await bounce(twice.id, transient('550 5.4.4 Invalid domain'));

    expect((await DeliverabilityService.getInsights(projectId)).repeatSoftBounces).toBe(1);

    const result = await DeliverabilityService.unsubscribeRepeatSoftBounces(projectId);

    expect(result).toEqual({updated: 1});
    const subscribed = await prisma.contact.findMany({where: {projectId, subscribed: true}, select: {id: true}});
    expect(subscribed.map(c => c.id).sort()).toEqual([twice.id, spamOnly.id].sort());
    // The cached insights were cleared, so the count reflects the unsubscribe straight away.
    expect((await DeliverabilityService.getInsights(projectId)).repeatSoftBounces).toBe(0);
  });
});
