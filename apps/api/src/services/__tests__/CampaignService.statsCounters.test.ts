import {randomUUID} from 'node:crypto';

import {beforeEach, describe, expect, it, vi} from 'vitest';
import {redis} from '../../database/redis';
import {CampaignService} from '../CampaignService';
import {Keys} from '../keys';
import {SesEventService} from '../SesEventService';
import {factories, getPrismaClient} from '../../../../../test/helpers';

/**
 * The campaign counters are materialized and never recomputed on read, so each of these
 * properties has to hold on its own: an event must not be counted twice, an event that arrives
 * after the send finalizes must still land, and there must be a path that repairs a counter
 * that drifted.
 *
 * The counters are recounted from the email rows rather than incremented, which is what makes
 * the first of those free -- SES delivers at least once, and a count cannot be inflated by a
 * replay.
 */
describe('CampaignService - stats counters', () => {
  const prisma = getPrismaClient();
  let projectId: string;
  let campaignId: string;

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
    const campaign = await factories.createCampaign({projectId, name: 'Counters'});
    campaignId = campaign.id;

    // One Redis key holds the dirty set for the whole worker, so an id left behind by an
    // earlier test would be swept by a later one and make its drain count wrong.
    await redis.del(Keys.Campaign.statsDirty());
  });

  async function sendTo(email: string, tracked: boolean | null = null) {
    const contact = await factories.createContact({projectId, email, subscribed: true});
    return prisma.email.create({
      data: {
        projectId,
        contactId: contact.id,
        campaignId,
        subject: 'Counters',
        body: '<p>x</p>',
        from: 'hello@plunk.test',
        sourceType: 'CAMPAIGN',
        messageId: `ses-${randomUUID()}`,
        sentAt: new Date(),
        tracked,
      },
    });
  }

  /**
   * One SES event, through the same handler the SNS webhook uses. The sweep is left to the
   * caller, so tests can assert on the window between the two.
   */
  const SES_EVENTS: Record<string, Record<string, unknown>> = {
    delivered: {eventType: 'Delivery'},
    opened: {eventType: 'Open', open: {}},
    clicked: {eventType: 'Click', click: {link: 'https://plunk.test/'}},
    bounced: {eventType: 'Bounce', bounce: {bounceType: 'Permanent'}},
    complained: {eventType: 'Complaint', complaint: {}},
  };

  async function receiveEvent(emailId: string, eventType: keyof typeof SES_EVENTS | string) {
    const event = SES_EVENTS[eventType];
    if (!event) {
      throw new Error(`Unknown event type ${eventType}`);
    }
    const email = await prisma.email.findUniqueOrThrow({where: {id: emailId}, include: {contact: true}});

    const outcome = await SesEventService.applyEvent({
      ...event,
      mail: {messageId: email.messageId, destination: [email.contact.email]},
    });
    expect(outcome).toBe('applied');
  }

  /**
   * SES delivers notifications at least once, so the same event can arrive twice. A counter that
   * went past `sentCount` would put the delivery rate over 100%.
   */
  describe('replayed events', () => {
    it.each(['delivered', 'opened', 'clicked', 'bounced', 'complained'] as const)(
      'counts a replayed %s once',
      async eventType => {
        const email = await sendTo(`${eventType}@example.com`);

        await receiveEvent(email.id, eventType);
        await receiveEvent(email.id, eventType);
        await CampaignService.sweepDirtyStats(10);

        const campaign = await prisma.campaign.findUnique({
          where: {id: campaignId},
          select: {
            deliveredCount: true,
            openedCount: true,
            clickedCount: true,
            bouncedCount: true,
            complainedCount: true,
          },
        });

        const counts = {
          delivered: campaign?.deliveredCount,
          opened: campaign?.openedCount,
          clicked: campaign?.clickedCount,
          bounced: campaign?.bouncedCount,
          complained: campaign?.complainedCount,
        };
        expect(counts[eventType]).toBe(1);
      },
    );

    it('never reports a delivery rate above 100%', async () => {
      const first = await sendTo('r1@example.com');
      const second = await sendTo('r2@example.com');
      await prisma.campaign.update({where: {id: campaignId}, data: {sentCount: 2}});

      for (const email of [first, second]) {
        await receiveEvent(email.id, 'delivered');
        await receiveEvent(email.id, 'delivered');
      }
      await CampaignService.sweepDirtyStats(10);

      const stats = await CampaignService.getStats(projectId, campaignId);
      expect(stats.deliveredCount).toBe(2);
      expect(stats.deliveryRate).toBe(100);
    });
  });

  /**
   * Opens and clicks arrive for days after a send finalizes, and `finalizeIfDone` will not run
   * again once the campaign is SENT -- so the sweep is the only thing that can still move these
   * counters.
   */
  describe('events after the send finalizes', () => {
    beforeEach(async () => {
      await prisma.campaign.update({
        where: {id: campaignId},
        data: {status: 'SENT', sentCount: 1, totalRecipients: 1},
      });
    });

    it('counts an open that arrives after finalization', async () => {
      const email = await sendTo('late@example.com');

      await receiveEvent(email.id, 'delivered');
      await receiveEvent(email.id, 'opened');
      await CampaignService.sweepDirtyStats(10);

      const stats = await CampaignService.getStats(projectId, campaignId);
      expect(stats.deliveredCount).toBe(1);
      expect(stats.openedCount).toBe(1);
      expect(stats.openRate).toBe(100);
    });

    it('leaves the counters behind until the sweep runs', async () => {
      const email = await sendTo('pending@example.com');

      await receiveEvent(email.id, 'delivered');

      expect((await CampaignService.getStats(projectId, campaignId)).deliveredCount).toBe(0);

      await CampaignService.sweepDirtyStats(10);

      expect((await CampaignService.getStats(projectId, campaignId)).deliveredCount).toBe(1);
    });

    it('drains the dirty set, so a campaign with no new events is not recounted', async () => {
      const email = await sendTo('once@example.com');
      await receiveEvent(email.id, 'delivered');

      expect(await CampaignService.sweepDirtyStats(10)).toBe(1);
      expect(await CampaignService.sweepDirtyStats(10)).toBe(0);
    });
  });

  /**
   * While a campaign is in flight, sent progress lives in Redis rather than as a per-recipient
   * increment on the campaign row, which would serialize every send on one row and leave a dead
   * tuple per email.
   */
  describe('live sent progress', () => {
    beforeEach(async () => {
      await prisma.campaign.update({where: {id: campaignId}, data: {status: 'SENDING'}});
    });

    it('reports progress while the campaign is sending', async () => {
      await CampaignService.countCampaignSent(campaignId, true);
      await CampaignService.countCampaignSent(campaignId, true);

      const stats = await CampaignService.getStats(projectId, campaignId);
      expect(stats.sentCount).toBe(2);
    });

    it('does not touch the campaign row while sending', async () => {
      await CampaignService.countCampaignSent(campaignId, true);

      const campaign = await prisma.campaign.findUnique({where: {id: campaignId}, select: {sentCount: true}});
      expect(campaign?.sentCount).toBe(0);
    });

    it('folds progress into the row on reconcile, without double counting', async () => {
      await sendTo('p1@example.com');
      await sendTo('p2@example.com');
      await CampaignService.countCampaignSent(campaignId, true);
      await CampaignService.countCampaignSent(campaignId, true);

      await CampaignService.reconcileStats(campaignId, {foldSentProgress: true});
      await prisma.campaign.update({where: {id: campaignId}, data: {status: 'SENT'}});

      const campaign = await prisma.campaign.findUnique({where: {id: campaignId}, select: {sentCount: true}});
      expect(campaign?.sentCount).toBe(2);
      expect((await CampaignService.getStats(projectId, campaignId)).sentCount).toBe(2);
    });

    /**
     * A sweep that ran mid-send must not settle `sentCount` against the Redis delta: the row
     * count and the delta move independently while the send is running, so writing the total and
     * dropping the key would lose every send that landed in between and walk the number
     * backwards. Only finalization folds them together.
     */
    it('leaves sent progress alone when the sweep reconciles a sending campaign', async () => {
      const email = await sendTo('inflight@example.com');
      await CampaignService.countCampaignSent(campaignId, true);

      await receiveEvent(email.id, 'delivered');
      await CampaignService.sweepDirtyStats(10);

      const stats = await CampaignService.getStats(projectId, campaignId);
      expect(stats.sentCount).toBe(1);
      expect(stats.deliveredCount).toBe(1);

      const campaign = await prisma.campaign.findUnique({where: {id: campaignId}, select: {sentCount: true}});
      expect(campaign?.sentCount).toBe(0);
    });
  });

  /**
   * An untracked email can record neither an open nor a click, so it stays out of both rates.
   */
  describe('open and click rates', () => {
    async function settle() {
      await CampaignService.reconcileStats(campaignId, {foldSentProgress: true});
      return CampaignService.getStats(projectId, campaignId);
    }

    it('are measured against the tracked emails', async () => {
      const opened = await sendTo('t1@example.com', true);
      await sendTo('t2@example.com', true);
      await sendTo('t3@example.com', false);
      await sendTo('t4@example.com', false);
      await receiveEvent(opened.id, 'delivered');
      await receiveEvent(opened.id, 'opened');

      expect(await settle()).toMatchObject({
        sentCount: 4,
        untrackedCount: 2,
        openRate: 50,
        clickRate: 0,
        deliveryRate: 25,
      });
    });

    it('are null when no email was tracked', async () => {
      await sendTo('u1@example.com', false);

      expect(await settle()).toMatchObject({sentCount: 1, untrackedCount: 1, openRate: null, clickRate: null});
    });

    it('count emails sent before tracking was recorded', async () => {
      const opened = await sendTo('o1@example.com');
      await sendTo('o2@example.com');
      await receiveEvent(opened.id, 'opened');

      expect(await settle()).toMatchObject({sentCount: 2, untrackedCount: 0, openRate: 50});
    });

    /** The recount reads the whole campaign, so on a very large one it can time out. */
    it('are null for an untracked campaign even when the recount at the end of the send failed', async () => {
      const email = await sendTo('f1@example.com', false);
      await prisma.email.update({where: {id: email.id}, data: {status: 'SENT'}});
      await prisma.campaign.update({where: {id: campaignId}, data: {status: 'SENDING', totalRecipients: 1}});
      const recount = vi.spyOn(CampaignService, 'reconcileStats').mockRejectedValueOnce(new Error('timeout'));

      await expect(CampaignService.finalizeIfDone(campaignId)).rejects.toThrow('timeout');
      recount.mockRestore();

      expect(await CampaignService.getStats(projectId, campaignId)).toMatchObject({sentCount: 1, openRate: null});
    });

    it('are 0 for a campaign that has not sent anything', async () => {
      expect(await CampaignService.getStats(projectId, campaignId)).toMatchObject({openRate: 0, clickRate: 0});
    });
  });

  /**
   * The repair path. It runs when a send finalizes and then from the sweep as events arrive --
   * never on read, which would make the polled stats endpoint slow.

   */
  describe('reconcileStats', () => {
    it('rebuilds every counter from the emails', async () => {
      const first = await sendTo('x1@example.com');
      const second = await sendTo('x2@example.com');
      const third = await sendTo('x3@example.com');

      await receiveEvent(first.id, 'delivered');
      await receiveEvent(first.id, 'opened');
      await receiveEvent(second.id, 'delivered');
      await receiveEvent(third.id, 'bounced');

      await prisma.campaign.update({
        where: {id: campaignId},
        data: {sentCount: 999, deliveredCount: 0, openedCount: 42, bouncedCount: 7},
      });

      await CampaignService.reconcileStats(campaignId, {foldSentProgress: true});

      const stats = await CampaignService.getStats(projectId, campaignId);
      expect(stats.sentCount).toBe(3);
      expect(stats.deliveredCount).toBe(2);
      expect(stats.openedCount).toBe(1);
      expect(stats.bouncedCount).toBe(1);
    });

    it('leaves sentCount alone unless asked to fold it', async () => {
      await sendTo('y1@example.com');
      await prisma.campaign.update({where: {id: campaignId}, data: {sentCount: 999}});

      await CampaignService.reconcileStats(campaignId);

      const campaign = await prisma.campaign.findUnique({where: {id: campaignId}, select: {sentCount: true}});
      expect(campaign?.sentCount).toBe(999);
    });

    it('leaves the unsubscribe count alone', async () => {
      await prisma.campaign.update({where: {id: campaignId}, data: {unsubscribedCount: 4}});

      await CampaignService.reconcileStats(campaignId);

      const campaign = await prisma.campaign.findUnique({where: {id: campaignId}, select: {unsubscribedCount: true}});
      expect(campaign?.unsubscribedCount).toBe(4);
    });

    it('counts only its own campaign', async () => {
      const other = await factories.createCampaign({projectId, name: 'Other'});
      const contact = await factories.createContact({projectId});
      await prisma.email.create({
        data: {
          projectId,
          contactId: contact.id,
          campaignId: other.id,
          subject: 'Other',
          body: '<p>x</p>',
          from: 'hello@plunk.test',
          sourceType: 'CAMPAIGN',
          sentAt: new Date(),
        },
      });
      await sendTo('own@example.com');

      await CampaignService.reconcileStats(campaignId, {foldSentProgress: true});

      const campaign = await prisma.campaign.findUnique({where: {id: campaignId}, select: {sentCount: true}});
      expect(campaign?.sentCount).toBe(1);
    });
  });
});
