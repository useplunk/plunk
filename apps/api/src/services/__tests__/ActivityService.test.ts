import {beforeEach, describe, expect, it} from 'vitest';
import {ActivityType} from '@plunk/types';
import {ActivityService} from '../ActivityService';
import {factories, getPrismaClient} from '../../../../../test/helpers';

/**
 * Subscription changes are stored as reserved-name events (`contact.subscribed`,
 * `contact.unsubscribed`) rather than in their own table, so the feed has to
 * promote them out of the generic `event.triggered` bucket.
 */
describe('ActivityService - subscription activities', () => {
  const prisma = getPrismaClient();
  let projectId: string;
  let contactId: string;

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;

    const contact = await factories.createContact({projectId});
    contactId = contact.id;

    await prisma.event.createMany({
      data: [
        {projectId, contactId, name: 'contact.subscribed'},
        {projectId, contactId, name: 'contact.unsubscribed', data: {reason: 'bounce'}},
        {projectId, contactId, name: 'user.signup'},
      ],
    });
  });

  it('surfaces the email a subscription change came from', async () => {
    const campaign = await prisma.campaign.create({
      data: {
        projectId,
        name: 'August update',
        subject: 'What we shipped',
        body: '<p>news</p>',
        from: 'hello@plunk.test',
        status: 'SENT',
      },
    });
    const email = await prisma.email.create({
      data: {
        projectId,
        contactId,
        campaignId: campaign.id,
        subject: 'What we shipped',
        body: '<p>news</p>',
        from: 'hello@plunk.test',
        sourceType: 'CAMPAIGN',
      },
    });
    await prisma.event.create({
      data: {projectId, contactId, emailId: email.id, name: 'contact.unsubscribed'},
    });

    const {data} = await ActivityService.getActivities(projectId, 50, undefined, [ActivityType.CONTACT_UNSUBSCRIBED]);

    const attributed = data.find(activity => activity.metadata.sourceEmailId === email.id);
    expect(attributed?.metadata.sourceSubject).toBe('What we shipped');
    expect(attributed?.metadata.campaignName).toBe('August update');

    // Events with no source email must not gain empty attribution keys.
    const unattributed = data.filter(activity => activity.metadata.sourceEmailId === undefined);
    expect(unattributed.length).toBeGreaterThan(0);
    for (const activity of unattributed) {
      expect(activity.metadata).not.toHaveProperty('sourceSubject');
    }
  });

  it('types subscription events separately from triggered events', async () => {
    const {data} = await ActivityService.getActivities(projectId);

    const types = data.map(activity => activity.type);
    expect(types).toContain(ActivityType.CONTACT_SUBSCRIBED);
    expect(types).toContain(ActivityType.CONTACT_UNSUBSCRIBED);
    expect(types).toContain(ActivityType.EVENT_TRIGGERED);

    const unsubscribed = data.find(activity => activity.type === ActivityType.CONTACT_UNSUBSCRIBED);
    expect(unsubscribed?.contactId).toBe(contactId);
    expect(unsubscribed?.metadata.eventData).toEqual({reason: 'bounce'});
  });

  it('excludes subscription events when filtering on triggered events', async () => {
    const {data} = await ActivityService.getActivities(projectId, 50, undefined, [ActivityType.EVENT_TRIGGERED]);

    expect(data).toHaveLength(1);
    expect(data[0]?.type).toBe(ActivityType.EVENT_TRIGGERED);
    expect(data[0]?.metadata.eventName).toBe('user.signup');
  });

  it('returns only the requested subscription type when filtering on it', async () => {
    const {data} = await ActivityService.getActivities(projectId, 50, undefined, [ActivityType.CONTACT_UNSUBSCRIBED]);

    expect(data).toHaveLength(1);
    expect(data[0]?.type).toBe(ActivityType.CONTACT_UNSUBSCRIBED);
  });

  it('returns both subscription types together without other events', async () => {
    const {data} = await ActivityService.getActivities(projectId, 50, undefined, [
      ActivityType.CONTACT_SUBSCRIBED,
      ActivityType.CONTACT_UNSUBSCRIBED,
    ]);

    expect(data.map(activity => activity.type).sort()).toEqual([
      ActivityType.CONTACT_SUBSCRIBED,
      ActivityType.CONTACT_UNSUBSCRIBED,
    ]);
  });
});

/**
 * Every open, click, bounce and delivery is written twice: as a timestamp on the email row
 * and as an email.* event. The feed reads email activity from the rows, so the events must
 * stay out of it, and the rows must still say what only the events know.
 */
describe('ActivityService - email activity', () => {
  const prisma = getPrismaClient();
  let projectId: string;
  let contactId: string;

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
    const contact = await factories.createContact({projectId});
    contactId = contact.id;
  });

  async function createEmail(data: {clickedAt?: Date; bouncedAt?: Date}) {
    const now = new Date();
    return prisma.email.create({
      data: {
        projectId,
        contactId,
        subject: 'Your receipt',
        body: '<p>receipt</p>',
        from: 'hello@plunk.test',
        sourceType: 'TRANSACTIONAL',
        sentAt: now,
        deliveredAt: data.bouncedAt ? null : now,
        openedAt: data.clickedAt ?? null,
        ...data,
      },
    });
  }

  it('shows an inbound email only as received, including when filtering by delivery', async () => {
    const email = await prisma.email.create({
      data: {
        projectId,
        contactId,
        subject: 'Inbound message',
        body: '<p>Hello</p>',
        from: 'inbox@plunk.test',
        sourceType: 'INBOUND',
        status: 'RECEIVED',
        deliveredAt: new Date(),
      },
    });

    const {data} = await ActivityService.getActivities(projectId);
    const emailActivities = data.filter(activity => activity.metadata.emailId === email.id);
    expect(emailActivities.map(activity => activity.type)).toEqual([ActivityType.EMAIL_RECEIVED]);
    expect(emailActivities[0]?.metadata.from).toBe('inbox@plunk.test');

    const delivered = await ActivityService.getActivities(projectId, 50, undefined, [ActivityType.EMAIL_DELIVERED]);
    expect(delivered.data).toHaveLength(0);

    const received = await ActivityService.getActivities(projectId, 50, undefined, [ActivityType.EMAIL_RECEIVED]);
    expect(received.data.map(activity => activity.id)).toEqual([`${email.id}_received`]);
  });

  it('keeps delivered activities for outbound emails', async () => {
    const email = await createEmail({});
    const {data} = await ActivityService.getActivities(projectId, 50, undefined, [ActivityType.EMAIL_DELIVERED]);
    expect(data.map(activity => activity.id)).toEqual([`${email.id}_delivered`]);
  });

  it("leaves Plunk's own email events out of the feed", async () => {
    const email = await createEmail({clickedAt: new Date()});
    await prisma.event.createMany({
      data: [
        {projectId, contactId, emailId: email.id, name: 'email.open'},
        {projectId, contactId, emailId: email.id, name: 'email.click', data: {link: 'https://plunk.test'}},
        {projectId, contactId, name: 'user.signup'},
      ],
    });

    const {data} = await ActivityService.getActivities(projectId);

    const eventNames = data.filter(a => a.type === ActivityType.EVENT_TRIGGERED).map(a => a.metadata.eventName);
    expect(eventNames).toEqual(['user.signup']);
    expect(data.map(a => a.type)).toContain(ActivityType.EMAIL_CLICKED);
  });

  it('attaches the first clicked link to a clicked email', async () => {
    const email = await createEmail({clickedAt: new Date()});
    await prisma.event.create({
      data: {projectId, contactId, emailId: email.id, name: 'email.click', data: {link: 'https://plunk.test/first'}},
    });
    await prisma.event.create({
      data: {projectId, contactId, emailId: email.id, name: 'email.click', data: {link: 'https://plunk.test/second'}},
    });

    const {data} = await ActivityService.getActivities(projectId, 50, undefined, [ActivityType.EMAIL_CLICKED]);

    expect(data).toHaveLength(1);
    expect(data[0]?.metadata.link).toBe('https://plunk.test/first');
    expect(data[0]?.metadata.emailId).toBe(email.id);
  });

  it('labels a bounce with the bounce that suppressed the contact, not a retry', async () => {
    const email = await createEmail({bouncedAt: new Date()});
    await prisma.event.create({
      data: {
        projectId,
        contactId,
        emailId: email.id,
        name: 'email.bounce',
        data: {bounceType: 'Transient', transientBounce: true},
      },
    });
    await prisma.event.create({
      data: {projectId, contactId, emailId: email.id, name: 'email.bounce', data: {bounceType: 'Permanent'}},
    });

    const {data} = await ActivityService.getActivities(projectId, 50, undefined, [ActivityType.EMAIL_BOUNCED]);

    expect(data).toHaveLength(1);
    expect(data[0]?.metadata.bounceType).toBe('Permanent');
  });
});

/**
 * Executions carry no projectId: the feed finds a project's through its workflows, taking
 * the newest of each and merging them, so ordering and paging must hold across workflows.
 */
describe('ActivityService - workflow activity', () => {
  const prisma = getPrismaClient();
  const DAY = 24 * 60 * 60 * 1000;
  let projectId: string;
  let contactId: string;

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
    contactId = (await factories.createContact({projectId})).id;
  });

  async function startExecution(workflowId: string, daysAgo: number) {
    return prisma.workflowExecution.create({
      data: {workflowId, contactId, startedAt: new Date(Date.now() - daysAgo * DAY)},
    });
  }

  it("merges the newest executions of every workflow, without other projects' or older ones", async () => {
    const onboarding = await factories.createWorkflow({projectId});
    const winback = await factories.createWorkflow({projectId});
    const a = await startExecution(onboarding.id, 1);
    const b = await startExecution(winback.id, 2);
    const c = await startExecution(onboarding.id, 3);
    await startExecution(winback.id, 45);

    const other = await factories.createUserWithProject();
    const otherContact = await factories.createContact({projectId: other.project.id});
    const otherWorkflow = await factories.createWorkflow({projectId: other.project.id});
    await prisma.workflowExecution.create({data: {workflowId: otherWorkflow.id, contactId: otherContact.id}});

    const {data} = await ActivityService.getActivities(projectId, 50, undefined, [ActivityType.WORKFLOW_STARTED]);

    expect(data.map(activity => activity.id)).toEqual([`${a.id}_started`, `${b.id}_started`, `${c.id}_started`]);
    expect(data[0]?.metadata.workflowId).toBe(onboarding.id);
  });

  it('pages through executions across workflows in start order', async () => {
    const onboarding = await factories.createWorkflow({projectId});
    const winback = await factories.createWorkflow({projectId});
    const started = [
      await startExecution(onboarding.id, 1),
      await startExecution(onboarding.id, 2),
      await startExecution(winback.id, 3),
      await startExecution(onboarding.id, 4),
      await startExecution(winback.id, 5),
    ];

    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await ActivityService.getActivities(projectId, 2, cursor, [ActivityType.WORKFLOW_STARTED]);
      seen.push(...page.data.map(activity => activity.id));
      cursor = page.cursor;
    } while (cursor);

    expect(seen).toEqual(started.map(execution => `${execution.id}_started`));
  });

  it('keeps an explicit startDate on every cursor page', async () => {
    const workflow = await factories.createWorkflow({projectId});
    const recent = [await startExecution(workflow.id, 1), await startExecution(workflow.id, 2)];
    await startExecution(workflow.id, 5);
    const startDate = new Date(Date.now() - 3 * DAY);

    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await ActivityService.getActivities(
        projectId,
        1,
        cursor,
        [ActivityType.WORKFLOW_STARTED],
        undefined,
        startDate,
      );
      seen.push(...page.data.map(activity => activity.id));
      cursor = page.cursor;
    } while (cursor);

    expect(seen).toEqual(recent.map(execution => `${execution.id}_started`));
  });

  it('lets cursor pages reach past the default 30-day window when no startDate is given', async () => {
    const workflow = await factories.createWorkflow({projectId});
    const recent = await startExecution(workflow.id, 1);
    const old = await startExecution(workflow.id, 45);

    const first = await ActivityService.getActivities(projectId, 50, undefined, [ActivityType.WORKFLOW_STARTED]);
    expect(first.data.map(activity => activity.id)).toEqual([`${recent.id}_started`]);

    // The dashboard continues from a cursor at its window's start, without a startDate
    const windowStart = Date.now() - 30 * DAY;
    const next = await ActivityService.getActivities(projectId, 50, `${windowStart}_`, [
      ActivityType.WORKFLOW_STARTED,
    ]);
    expect(next.data.map(activity => activity.id)).toEqual([`${old.id}_started`]);
  });
});

describe('delivered filter with newer inbound rows', () => {
  const prisma = getPrismaClient();
  let projectId: string;
  let contactId: string;

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
    contactId = (await factories.createContact({projectId})).id;
  });

  it('still returns an outbound delivery when the newest emails are inbound', async () => {
    const outbound = await prisma.email.create({
      data: {
        projectId,
        contactId,
        subject: 'Outbound',
        body: '<p>x</p>',
        from: 'a@plunk.test',
        sourceType: 'TRANSACTIONAL',
        status: 'DELIVERED',
        sentAt: new Date(Date.now() - 120000),
        deliveredAt: new Date(Date.now() - 120000),
        createdAt: new Date(Date.now() - 120000),
      },
    });
    for (let i = 0; i < 3; i++) {
      await prisma.email.create({
        data: {
          projectId,
          contactId,
          subject: `Inbound ${i}`,
          body: '<p>x</p>',
          from: 'inbox@plunk.test',
          sourceType: 'INBOUND',
          status: 'RECEIVED',
          deliveredAt: new Date(),
        },
      });
    }
    const {data} = await ActivityService.getActivities(projectId, 2, undefined, [ActivityType.EMAIL_DELIVERED]);
    expect(data.map(a => a.id)).toEqual([`${outbound.id}_delivered`]);
  });
});

describe('getStats with inbound rows', () => {
  const prisma = getPrismaClient();
  let projectId: string;
  let contactId: string;

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
    contactId = (await factories.createContact({projectId})).id;
  });

  it('does not count received emails as sent, so open and click rates are not deflated', async () => {
    await prisma.email.create({
      data: {
        projectId,
        contactId,
        subject: 'Outbound',
        body: '<p>x</p>',
        from: 'a@plunk.test',
        sourceType: 'TRANSACTIONAL',
        status: 'DELIVERED',
        deliveredAt: new Date(),
        openedAt: new Date(),
        clickedAt: new Date(),
      },
    });
    for (let i = 0; i < 3; i++) {
      await prisma.email.create({
        data: {
          projectId,
          contactId,
          subject: `Inbound ${i}`,
          body: '<p>x</p>',
          from: 'inbox@plunk.test',
          sourceType: 'INBOUND',
          status: 'RECEIVED',
          deliveredAt: new Date(),
        },
      });
    }

    const stats = await ActivityService.getStats(projectId);

    expect(stats.totalEmailsSent).toBe(1);
    expect(stats.openRate).toBe(100);
    expect(stats.clickRate).toBe(100);
  });

  it('leaves untracked emails out of the open and click rates', async () => {
    const email = {projectId, contactId, subject: 'x', body: '<p>x</p>', from: 'a@plunk.test', sentAt: new Date()};
    const untracked = {...email, sourceType: 'TRANSACTIONAL' as const, tracked: false};
    await prisma.email.create({data: untracked});

    expect(await ActivityService.getStats(projectId)).toMatchObject({totalEmailsSent: 1, openRate: null, clickRate: null});

    await ActivityService.invalidateStatsCache(projectId);
    await prisma.email.createMany({
      data: [
        {...untracked, tracked: true, openedAt: new Date()},
        // Sent before tracking was recorded
        {...untracked, tracked: null},
      ],
    });

    expect(await ActivityService.getStats(projectId)).toMatchObject({
      totalEmailsSent: 3,
      totalEmailsOpened: 1,
      openRate: 50,
      clickRate: 0,
    });
  });

  it('returns the same email figures without the event and workflow counts', async () => {
    await prisma.email.create({
      data: {
        projectId,
        contactId,
        subject: 'x',
        body: '<p>x</p>',
        from: 'a@plunk.test',
        sourceType: 'TRANSACTIONAL',
        sentAt: new Date(),
        openedAt: new Date(),
      },
    });
    await prisma.event.create({data: {projectId, contactId, name: 'signup'}});

    // The last call reads from the cache, which must not hold the full stats by then
    const emailStats = await ActivityService.getEmailStats(projectId);
    const stats = await ActivityService.getStats(projectId);

    expect(emailStats).toEqual({
      totalEmailsSent: 1,
      totalEmailsOpened: 1,
      totalEmailsClicked: 0,
      openRate: 100,
      clickRate: 0,
    });
    expect(stats).toEqual({...emailStats, totalEvents: 1, totalWorkflowsStarted: 0});
    expect(await ActivityService.getEmailStats(projectId)).toEqual(emailStats);
  });
});
