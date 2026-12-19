import {beforeEach, describe, expect, it} from 'vitest';
import {CampaignService} from '../CampaignService';
import {factories, getPrismaClient} from '../../../../../test/helpers';

/**
 * The bounce and complaint drill-downs answer "who", and their whole value is that the list
 * agrees with the figure the reader clicked to open it.
 *
 * The list selects on `status`, so that agreement rests on BOUNCED and COMPLAINED being
 * terminal -- the `nextStatus` guard in SesEventService, covered in SesEventService.test.ts.
 * What is covered here is everything downstream of that: ordering, the cursor, the total,
 * and project scoping.
 */
describe('CampaignService - listRecipients', () => {
  const prisma = getPrismaClient();
  let projectId: string;
  let campaignId: string;

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
    const campaign = await factories.createCampaign({projectId, name: 'Recipients'});
    campaignId = campaign.id;
  });

  async function sendTo(email: string, stamps: Record<string, unknown> = {}) {
    const contact = await factories.createContact({projectId, email, subscribed: true});
    return prisma.email.create({
      data: {
        projectId,
        contactId: contact.id,
        campaignId,
        subject: 'Recipients',
        body: '<p>x</p>',
        from: 'hello@plunk.test',
        sourceType: 'CAMPAIGN',
        sentAt: new Date(),
        ...stamps,
      },
    });
  }

  it('lists the contacts behind each figure, newest first', async () => {
    await sendTo('delivered@plunk.test', {status: 'DELIVERED', deliveredAt: new Date()});
    await sendTo('older@plunk.test', {status: 'BOUNCED', bouncedAt: new Date('2026-01-01T10:00:00Z')});
    await sendTo('newer@plunk.test', {status: 'BOUNCED', bouncedAt: new Date('2026-01-02T10:00:00Z')});

    const result = await CampaignService.listRecipients(projectId, campaignId, 'bounced');

    expect(result.data.map(r => r.email)).toEqual(['newer@plunk.test', 'older@plunk.test']);
    expect(result.hasMore).toBe(false);
  });

  it('keeps the three lists apart', async () => {
    await sendTo('bounced@plunk.test', {status: 'BOUNCED', bouncedAt: new Date()});
    await sendTo('complained@plunk.test', {status: 'COMPLAINED', complainedAt: new Date()});
    // An opt-out has no status of its own: the email stays delivered, or opened.
    await sendTo('unsubscribed@plunk.test', {status: 'OPENED', unsubscribedAt: new Date()});

    const lists = await Promise.all(
      (['bounced', 'complained', 'unsubscribed'] as const).map(type =>
        CampaignService.listRecipients(projectId, campaignId, type),
      ),
    );

    expect(lists.map(list => list.data.map(r => r.email))).toEqual([
      ['bounced@plunk.test'],
      ['complained@plunk.test'],
      ['unsubscribed@plunk.test'],
    ]);
  });

  it('lists opt-outs newest first, whatever the email status', async () => {
    await sendTo('older@plunk.test', {status: 'DELIVERED', unsubscribedAt: new Date('2026-01-01T10:00:00Z')});
    await sendTo('newer@plunk.test', {status: 'CLICKED', unsubscribedAt: new Date('2026-01-02T10:00:00Z')});
    await sendTo('stayed@plunk.test', {status: 'OPENED'});

    const result = await CampaignService.listRecipients(projectId, campaignId, 'unsubscribed');

    expect(result.data.map(r => r.email)).toEqual(['newer@plunk.test', 'older@plunk.test']);
    expect(result.data[1]?.occurredAt).toBe('2026-01-01T10:00:00.000Z');
  });

  it('pages through opt-outs that share a timestamp without skipping or repeating', async () => {
    const unsubscribedAt = new Date('2026-01-01T10:00:00Z');
    for (const email of ['a@plunk.test', 'b@plunk.test', 'c@plunk.test']) {
      await sendTo(email, {status: 'DELIVERED', unsubscribedAt});
    }

    const seen: string[] = [];
    let cursor: string | undefined;

    do {
      const page = await CampaignService.listRecipients(projectId, campaignId, 'unsubscribed', {limit: 2, cursor});
      seen.push(...page.data.map(r => r.email));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);

    expect(seen.sort()).toEqual(['a@plunk.test', 'b@plunk.test', 'c@plunk.test']);
  });

  it('reports the timestamp of the event, not of the send', async () => {
    const complainedAt = new Date('2026-03-04T09:00:00Z');
    await sendTo('when@plunk.test', {status: 'COMPLAINED', complainedAt});

    const result = await CampaignService.listRecipients(projectId, campaignId, 'complained');

    expect(result.data[0]?.occurredAt).toBe(complainedAt.toISOString());
  });

  /**
   * A bounce storm stamps many rows inside the same millisecond, so the cursor carries the id
   * as well. On the timestamp alone, paging through a tie would skip or repeat every row in it.
   */
  it('pages through rows that share a timestamp without skipping or repeating', async () => {
    const bouncedAt = new Date('2026-01-01T10:00:00Z');
    for (const email of ['a@plunk.test', 'b@plunk.test', 'c@plunk.test', 'd@plunk.test']) {
      await sendTo(email, {status: 'BOUNCED', bouncedAt});
    }

    const seen: string[] = [];
    let cursor: string | undefined;

    do {
      const page = await CampaignService.listRecipients(projectId, campaignId, 'bounced', {limit: 2, cursor});
      seen.push(...page.data.map(r => r.email));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);

    expect(seen.sort()).toEqual(['a@plunk.test', 'b@plunk.test', 'c@plunk.test', 'd@plunk.test']);
    expect(new Set(seen).size).toBe(4);
  });

  // The counter and the single row disagree on purpose: the total must come from the counter
  it.each([
    ['bounced', {status: 'BOUNCED', bouncedAt: new Date()}, {bouncedCount: 7}],
    ['unsubscribed', {status: 'DELIVERED', unsubscribedAt: new Date()}, {unsubscribedCount: 7}],
  ] as const)('reports the campaign counter as the %s total rather than recounting', async (kind, row, counter) => {
    await sendTo('one@plunk.test', row);
    await prisma.campaign.update({where: {id: campaignId}, data: counter});

    const result = await CampaignService.listRecipients(projectId, campaignId, kind);

    expect(result.total).toBe(7);
  });

  it('lists who opened and who clicked, by first open and first click, newest first', async () => {
    await sendTo('older@plunk.test', {
      status: 'OPENED',
      deliveredAt: new Date(),
      openedAt: new Date('2026-01-01T10:00:00Z'),
    });
    await sendTo('newer@plunk.test', {
      status: 'CLICKED',
      deliveredAt: new Date(),
      openedAt: new Date('2026-01-02T10:00:00Z'),
      clickedAt: new Date('2026-01-02T10:05:00Z'),
    });
    await sendTo('ignored@plunk.test', {status: 'DELIVERED', deliveredAt: new Date()});

    const opened = await CampaignService.listRecipients(projectId, campaignId, 'opened');
    const clicked = await CampaignService.listRecipients(projectId, campaignId, 'clicked');

    expect(opened.data.map(r => r.email)).toEqual(['newer@plunk.test', 'older@plunk.test']);
    expect(clicked.data.map(r => r.email)).toEqual(['newer@plunk.test']);
    expect(clicked.data[0]?.occurredAt).toBe('2026-01-02T10:05:00.000Z');
  });

  /**
   * An open that later turned into a complaint is still an open: the list selects on
   * openedAt, like the counter, not on a status the complaint has since replaced.
   */
  it('keeps an opener on the opened list after they complain', async () => {
    await sendTo('opened-then-complained@plunk.test', {
      status: 'COMPLAINED',
      openedAt: new Date(),
      complainedAt: new Date(),
    });

    const result = await CampaignService.listRecipients(projectId, campaignId, 'opened');

    expect(result.data.map(r => r.email)).toEqual(['opened-then-complained@plunk.test']);
  });

  it.each([
    ['opened', {status: 'OPENED', openedAt: new Date()}, {openedCount: 7}],
    ['clicked', {status: 'CLICKED', openedAt: new Date(), clickedAt: new Date()}, {clickedCount: 7}],
  ] as const)('reports the campaign counter as the %s total', async (kind, row, counter) => {
    await sendTo('one@plunk.test', row);
    await prisma.campaign.update({where: {id: campaignId}, data: counter});

    const result = await CampaignService.listRecipients(projectId, campaignId, kind);

    expect(result.total).toBe(7);
  });

  describe('unopened', () => {
    it('lists only recipients it reached who did nothing since', async () => {
      await sendTo('sent@plunk.test', {status: 'SENT'});
      await sendTo('delivered@plunk.test', {status: 'DELIVERED', deliveredAt: new Date()});
      // Opted out without opening: still did not open it.
      await sendTo('optout@plunk.test', {status: 'DELIVERED', deliveredAt: new Date(), unsubscribedAt: new Date()});
      await sendTo('opened@plunk.test', {status: 'OPENED', openedAt: new Date()});
      // Clicked with images blocked: no openedAt, but engaged all the same.
      await sendTo('clicked@plunk.test', {status: 'CLICKED', clickedAt: new Date()});
      await sendTo('bounced@plunk.test', {status: 'BOUNCED', bouncedAt: new Date()});
      await sendTo('complained@plunk.test', {status: 'COMPLAINED', complainedAt: new Date()});
      // Never left the queue: it did not reach anyone, so there is nothing to not open.
      await sendTo('failed@plunk.test', {status: 'FAILED', sentAt: null});

      const result = await CampaignService.listRecipients(projectId, campaignId, 'unopened');

      expect(result.data.map(r => r.email).sort()).toEqual([
        'delivered@plunk.test',
        'optout@plunk.test',
        'sent@plunk.test',
      ]);
    });

    it('reports when each email was sent, and no total', async () => {
      const sentAt = new Date('2026-02-03T08:00:00Z');
      await sendTo('quiet@plunk.test', {status: 'DELIVERED', sentAt, deliveredAt: new Date()});

      const result = await CampaignService.listRecipients(projectId, campaignId, 'unopened');

      expect(result.data[0]?.occurredAt).toBe(sentAt.toISOString());
      expect(result.total).toBeUndefined();
    });

    it('pages through every recipient without skipping or repeating', async () => {
      const addresses = ['a', 'b', 'c', 'd', 'e'].map(l => `${l}@plunk.test`);
      for (const email of addresses) {
        await sendTo(email, {status: 'DELIVERED', deliveredAt: new Date()});
      }

      const seen: string[] = [];
      let cursor: string | undefined;

      do {
        const page = await CampaignService.listRecipients(projectId, campaignId, 'unopened', {limit: 2, cursor});
        seen.push(...page.data.map(r => r.email));
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);

      expect(seen.sort()).toEqual(addresses);
      expect(new Set(seen).size).toBe(addresses.length);
    });

    it('starts over rather than misreading a cursor from a timestamp-ordered list', async () => {
      await sendTo('bounced@plunk.test', {status: 'BOUNCED', bouncedAt: new Date()});
      await sendTo('bounced2@plunk.test', {status: 'BOUNCED', bouncedAt: new Date()});
      await sendTo('quiet@plunk.test', {status: 'DELIVERED', deliveredAt: new Date()});

      const bounced = await CampaignService.listRecipients(projectId, campaignId, 'bounced', {limit: 1});
      const result = await CampaignService.listRecipients(projectId, campaignId, 'unopened', {cursor: bounced.cursor});

      expect(result.data.map(r => r.email)).toEqual(['quiet@plunk.test']);
    });
  });

  describe('all and delivered', () => {
    async function sendMixed() {
      await sendTo('sent@plunk.test', {status: 'SENT'});
      await sendTo('delivered@plunk.test', {status: 'DELIVERED', deliveredAt: new Date()});
      await sendTo('opened@plunk.test', {status: 'OPENED', deliveredAt: new Date(), openedAt: new Date()});
      // SES can report a bounce after a delivery; it still counts as delivered.
      await sendTo('late-bounce@plunk.test', {status: 'BOUNCED', deliveredAt: new Date(), bouncedAt: new Date()});
      await sendTo('bounced@plunk.test', {status: 'BOUNCED', bouncedAt: new Date()});
      await sendTo('failed@plunk.test', {status: 'FAILED', sentAt: null, error: 'Rejected'});
    }

    it('lists every email the campaign created, whatever happened to it', async () => {
      await sendMixed();

      const result = await CampaignService.listRecipients(projectId, campaignId, 'all');

      expect(result.data.map(r => r.email).sort()).toEqual([
        'bounced@plunk.test',
        'delivered@plunk.test',
        'failed@plunk.test',
        'late-bounce@plunk.test',
        'opened@plunk.test',
        'sent@plunk.test',
      ]);
      expect(result.total).toBeUndefined();
    });

    it('lists delivered on deliveredAt, the predicate deliveredCount counts, with that total', async () => {
      await sendMixed();
      await prisma.campaign.update({where: {id: campaignId}, data: {deliveredCount: 3}});

      const result = await CampaignService.listRecipients(projectId, campaignId, 'delivered');

      expect(result.data.map(r => r.email).sort()).toEqual([
        'delivered@plunk.test',
        'late-bounce@plunk.test',
        'opened@plunk.test',
      ]);
      expect(result.total).toBe(3);
    });

    it('dates an email that never left by when it was created', async () => {
      const failed = await sendTo('failed@plunk.test', {status: 'FAILED', sentAt: null});

      const result = await CampaignService.listRecipients(projectId, campaignId, 'all');

      expect(result.data[0]?.occurredAt).toBe(failed.createdAt.toISOString());
      expect(result.data[0]?.sentAt).toBeNull();
    });

    it('pages through everyone without skipping or repeating', async () => {
      await sendMixed();

      const seen: string[] = [];
      let cursor: string | undefined;

      do {
        const page = await CampaignService.listRecipients(projectId, campaignId, 'all', {limit: 4, cursor});
        seen.push(...page.data.map(r => r.email));
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);

      expect(seen).toHaveLength(6);
      expect(new Set(seen).size).toBe(6);
    });
  });

  it('carries each email delivery facts on every row, and never its content', async () => {
    const sentAt = new Date('2026-03-01T09:00:00Z');
    const deliveredAt = new Date('2026-03-01T09:00:05Z');
    const openedAt = new Date('2026-03-01T10:00:00Z');
    const clickedAt = new Date('2026-03-01T10:01:00Z');
    const unsubscribedAt = new Date('2026-03-01T10:02:00Z');
    await sendTo('engaged@plunk.test', {
      status: 'CLICKED',
      sentAt,
      deliveredAt,
      openedAt,
      clickedAt,
      unsubscribedAt,
      opens: 3,
      clicks: 2,
    });

    for (const type of ['all', 'opened'] as const) {
      const [row] = (await CampaignService.listRecipients(projectId, campaignId, type)).data;

      expect(row).toMatchObject({
        email: 'engaged@plunk.test',
        status: 'CLICKED',
        sentAt: sentAt.toISOString(),
        deliveredAt: deliveredAt.toISOString(),
        openedAt: openedAt.toISOString(),
        clickedAt: clickedAt.toISOString(),
        bouncedAt: null,
        complainedAt: null,
        unsubscribedAt: unsubscribedAt.toISOString(),
        opens: 3,
        clicks: 2,
        error: null,
      });
      expect(row).not.toHaveProperty('body');
    }
  });

  it('falls back to the first page when handed a cursor it did not issue', async () => {
    await sendTo('only@plunk.test', {status: 'BOUNCED', bouncedAt: new Date()});

    const result = await CampaignService.listRecipients(projectId, campaignId, 'bounced', {cursor: 'not-a-cursor'});

    expect(result.data.map(r => r.email)).toEqual(['only@plunk.test']);
  });

  it('refuses a campaign belonging to another project', async () => {
    const {project: other} = await factories.createUserWithProject();

    await expect(CampaignService.listRecipients(other.id, campaignId, 'bounced')).rejects.toThrow();
  });
});
