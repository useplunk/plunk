import {beforeEach, describe, expect, it} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {AnalyticsService, type AnalyticsQuery} from '../AnalyticsService.js';

/** Open and click rates leave out emails that were sent without tracking. */
describe('AnalyticsService - tracked emails', () => {
  const prisma = getPrismaClient();
  let query: AnalyticsQuery;

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    const contact = await factories.createContact({projectId: project.id});
    const now = Date.now();
    query = {
      projectId: project.id,
      from: new Date(now - 3_600_000),
      to: new Date(now + 3_600_000),
      tz: 'UTC',
      stream: 'ALL',
    };

    const email = {
      projectId: project.id,
      contactId: contact.id,
      subject: 'x',
      body: '<p>x</p>',
      from: 'a@plunk.test',
      sentAt: new Date(),
      deliveredAt: new Date(),
    };
    await prisma.email.createMany({
      data: [
        // Workflow: one tracked and opened, one from before tracking was recorded, two untracked
        {...email, sourceType: 'WORKFLOW', tracked: true, openedAt: new Date()},
        {...email, sourceType: 'WORKFLOW', tracked: null},
        {...email, sourceType: 'WORKFLOW', tracked: false},
        {...email, sourceType: 'WORKFLOW', tracked: false},
        {...email, sourceType: 'TRANSACTIONAL', tracked: false},
      ],
    });
  });

  it('measures the overview against tracked emails, per stream and in total', async () => {
    const {current, streams} = await AnalyticsService.getOverview(query);
    const stream = (name: string) => streams.find(row => row.stream === name);

    expect(current).toMatchObject({
      sent: 5,
      untracked: 3,
      openRate: 50,
      clickRate: 0,
      clickToOpenRate: 0,
      deliveryRate: 100,
    });
    expect(stream('WORKFLOW')).toMatchObject({sent: 4, untracked: 2, openRate: 50});
    expect(stream('TRANSACTIONAL')).toMatchObject({sent: 1, openRate: null, clickRate: null, clickToOpenRate: null});
    // Nothing sent is not the same as nothing tracked
    expect(stream('CAMPAIGN')).toMatchObject({sent: 0, openRate: 0});
  });

  it('carries the untracked count through the timeseries and the leaderboard', async () => {
    const {current} = await AnalyticsService.getTimeseries(query);
    expect(current.reduce((total, point) => total + point.untracked, 0)).toBe(3);

    const {rows} = await AnalyticsService.getLeaderboard(query, 'templates');
    expect(rows[0]).toMatchObject({sent: 1, untracked: 1, openRate: null});
  });
});
