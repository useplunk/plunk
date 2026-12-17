import {beforeEach, describe, expect, it} from 'vitest';
import {type SegmentFilter, SegmentService} from '../SegmentService';
import {factories, getPrismaClient} from '../../../../../test/helpers';

// Type for intentionally invalid filter input (used for testing validation)
type InvalidFilterInput = Partial<SegmentFilter>;

describe('SegmentService', () => {
  let projectId: string;
  const prisma = getPrismaClient();

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
  });

  describe('Segment Filtering', () => {
    it('returns no contacts and a total of 0 when nothing matches', async () => {
      await factories.createContact({
        projectId,
        data: {plan: 'free'},
      });

      const segment = await factories.createSegment(projectId, {
        name: 'Enterprise Users',
        filters: [{field: 'data.plan', operator: 'equals', value: 'enterprise'}],
      });

      const result = await SegmentService.getContacts(projectId, segment.id);

      expect(result.data).toHaveLength(0);
      expect(result.total).toBe(0);
    });
  });

  describe('Segment Membership', () => {
    it('should return correct member count', async () => {
      await factories.createContact({
        projectId,
        subscribed: true,
      });
      await factories.createContact({
        projectId,
        subscribed: true,
      });
      await factories.createContact({
        projectId,
        subscribed: false,
      });

      const segment = await factories.createSegment(projectId, {
        filters: [{field: 'subscribed', operator: 'equals', value: true}],
      });

      const result = await SegmentService.getContacts(projectId, segment.id);

      expect(result.total).toBe(2);
      expect(result.data).toHaveLength(2);
    });

    it('should support pagination', async () => {
      for (let i = 0; i < 25; i++) {
        await factories.createContact({
          projectId,
          subscribed: true,
        });
      }

      const segment = await factories.createSegment(projectId, {
        filters: [{field: 'subscribed', operator: 'equals', value: true}],
      });

      const page1 = await SegmentService.getContacts(projectId, segment.id, 1, 10);
      expect(page1.data).toHaveLength(10);
      expect(page1.total).toBe(25);
      expect(page1.totalPages).toBe(3);

      const page2 = await SegmentService.getContacts(projectId, segment.id, 2, 10);
      expect(page2.data).toHaveLength(10);

      const page3 = await SegmentService.getContacts(projectId, segment.id, 3, 10);
      expect(page3.data).toHaveLength(5);
    });
  });

  describe('Segment Management', () => {
    it('should list all segments for a project', async () => {
      await factories.createSegment(projectId, {name: 'Segment 1'});
      await factories.createSegment(projectId, {name: 'Segment 2'});
      await factories.createSegment(projectId, {name: 'Segment 3'});

      const segments = await SegmentService.list(projectId);

      expect(segments).toHaveLength(3);
    });

    it('should get specific segment by id', async () => {
      const segment = await factories.createSegment(projectId, {
        name: 'Test Segment',
      });

      const retrieved = await SegmentService.get(projectId, segment.id);

      expect(retrieved.id).toBe(segment.id);
      expect(retrieved.name).toBe('Test Segment');
    });

    it('should throw error when segment not found', async () => {
      await expect(SegmentService.get(projectId, 'non-existent-id')).rejects.toThrow('Segment not found');
    });
  });

  describe('Dynamic Segment Updates', () => {
    it('should reflect in segment when contact data changes', async () => {
      const contact = await factories.createContact({
        projectId,
        data: {plan: 'free'},
      });

      const proSegment = await factories.createSegment(projectId, {
        name: 'Pro Users',
        filters: [{field: 'data.plan', operator: 'equals', value: 'pro'}],
      });

      // Initially not in segment
      let result = await SegmentService.getContacts(projectId, proSegment.id);
      expect(result.data).toHaveLength(0);

      // Update contact to pro plan
      await prisma.contact.update({
        where: {id: contact.id},
        data: {data: {plan: 'pro'}},
      });

      // Should now be in segment
      result = await SegmentService.getContacts(projectId, proSegment.id);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].id).toBe(contact.id);
    });

    it('should be removed from segment when criteria no longer met', async () => {
      const contact = await factories.createContact({
        projectId,
        subscribed: true,
      });

      const segment = await factories.createSegment(projectId, {
        filters: [{field: 'subscribed', operator: 'equals', value: true}],
      });

      // Initially in segment
      let result = await SegmentService.getContacts(projectId, segment.id);
      expect(result.data).toHaveLength(1);

      // Unsubscribe contact
      await prisma.contact.update({
        where: {id: contact.id},
        data: {subscribed: false},
      });

      // Should no longer be in segment
      result = await SegmentService.getContacts(projectId, segment.id);
      expect(result.data).toHaveLength(0);
    });
  });

  describe('Delete Protection for Active Campaigns', () => {
    it('should BLOCK deleting segment used in DRAFT campaigns', async () => {
      const segment = await factories.createSegment(projectId, {
        name: 'VIP Customers',
        filters: [{field: 'subscribed', operator: 'equals', value: true}],
      });

      await factories.createCampaign({
        projectId,
        segmentId: segment.id,
        status: 'DRAFT',
      });

      await expect(SegmentService.delete(projectId, segment.id)).rejects.toThrow(
        /cannot delete segment.*active campaign/i,
      );
    });

    it('should BLOCK deleting segment used in SCHEDULED campaigns', async () => {
      const segment = await factories.createSegment(projectId);

      await factories.createScheduledCampaign({
        projectId,
        segmentId: segment.id,
      });

      await expect(SegmentService.delete(projectId, segment.id)).rejects.toThrow(
        /cannot delete segment.*active campaign/i,
      );
    });

    it('should ALLOW deleting segment if all campaigns are SENT', async () => {
      const segment = await factories.createSegment(projectId);

      await factories.createCampaign({
        projectId,
        segmentId: segment.id,
        status: 'SENT',
      });

      await SegmentService.delete(projectId, segment.id);

      const deleted = await prisma.segment.findUnique({
        where: {id: segment.id},
      });
      expect(deleted).toBeNull();
    });

    it('should show count of blocking campaigns in error message', async () => {
      const segment = await factories.createSegment(projectId);

      await factories.createCampaign({
        projectId,
        segmentId: segment.id,
        status: 'DRAFT',
      });
      await factories.createCampaign({
        projectId,
        segmentId: segment.id,
        status: 'SCHEDULED',
      });

      await expect(SegmentService.delete(projectId, segment.id)).rejects.toThrow(/2.*active campaign/i);
    });
  });

  describe('Filter Validation', () => {
    it('should REJECT empty filters array', async () => {
      await expect(
        SegmentService.create(projectId, {
          name: 'Invalid Segment',
          condition: {
            logic: 'AND',
            groups: [{filters: []}],
          },
        }),
      ).rejects.toThrow(/at least one filter/i);
    });

    it('should REJECT filter without field', async () => {
      await expect(
        SegmentService.create(projectId, {
          name: 'Invalid Segment',
          condition: {
            logic: 'AND',
            groups: [
              {
                filters: [
                  {
                    // Intentionally missing field, cast to bypass compile-time validation
                    operator: 'equals',
                    value: 'test',
                  } as InvalidFilterInput as SegmentFilter,
                ],
              },
            ],
          },
        }),
      ).rejects.toThrow(/field is required/i);
    });

    it('should REJECT invalid operators', async () => {
      await expect(
        SegmentService.create(projectId, {
          name: 'Invalid Segment',
          condition: {
            logic: 'AND',
            groups: [
              {
                filters: [
                  {
                    field: 'email',
                    // Intentionally invalid operator
                    operator: 'DROP TABLE contacts;',
                    value: 'test',
                  } as InvalidFilterInput as SegmentFilter,
                ],
              },
            ],
          },
        }),
      ).rejects.toThrow(/invalid operator/i);
    });

    it('should REJECT operators that need values without values', async () => {
      await expect(
        SegmentService.create(projectId, {
          name: 'Invalid Segment',
          condition: {
            logic: 'AND',
            groups: [
              {
                filters: [
                  {
                    field: 'email',
                    operator: 'equals',
                    // Value intentionally omitted
                  } as InvalidFilterInput as SegmentFilter,
                ],
              },
            ],
          },
        }),
      ).rejects.toThrow(/requires a value/i);
    });

    it('should ACCEPT valid filters', async () => {
      const segment = await SegmentService.create(projectId, {
        name: 'Valid Segment',
        condition: {
          logic: 'AND',
          groups: [
            {
              filters: [
                {
                  field: 'subscribed',
                  operator: 'equals',
                  value: true,
                },
              ],
            },
          ],
        },
      });

      expect(segment.id).toBeDefined();
      expect(segment.name).toBe('Valid Segment');
    });
  });

  describe('Static Segment addContacts (email normalization)', () => {
    async function createStaticSegment() {
      return prisma.segment.create({data: {projectId, name: `Static ${Date.now()}`, type: 'STATIC'}});
    }

    it('matches an existing contact regardless of input casing', async () => {
      const contact = await factories.createContact({projectId, email: 'member@example.com'});
      const segment = await createStaticSegment();

      const result = await SegmentService.addContacts(projectId, segment.id, ['MEMBER@Example.com']);

      expect(result.added).toBe(1);
      expect(result.notFound).toEqual([]);
      const memberships = await prisma.segmentMembership.findMany({where: {segmentId: segment.id}});
      expect(memberships.map(m => m.contactId)).toEqual([contact.id]);
    });

    it('creates missing contacts with a normalized email', async () => {
      const segment = await createStaticSegment();

      await SegmentService.addContacts(projectId, segment.id, ['New@Example.COM'], true);

      const created = await prisma.contact.findMany({where: {projectId}});
      expect(created).toHaveLength(1);
      expect(created[0]?.email).toBe('new@example.com');
    });

    it('collapses case-variants in the same request into one contact', async () => {
      const segment = await createStaticSegment();

      await SegmentService.addContacts(projectId, segment.id, ['Dup@example.com', 'dup@example.com'], true);

      const created = await prisma.contact.findMany({where: {projectId}});
      expect(created).toHaveLength(1);
    });
  });
});
