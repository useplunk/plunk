import {type Contact, type Email, Prisma, type Segment} from '@plunk/db';
import type {PaginatedResponse} from '@plunk/types';
import type {FilterCondition, FilterGroup, SegmentFilter} from '@plunk/shared';
import {
  conditionFilters,
  dayRange,
  DURATION_OPERATORS,
  DURATION_UNITS,
  durationToMs,
  type DurationUnit,
  type EmailActivity,
  isEmailActivity,
  MEMBERSHIP_OPERATORS,
  ORDERING_OPERATORS,
  SEGMENT_OPERATORS,
  type SegmentSchemas,
  VALUELESS_OPERATORS,
} from '@plunk/shared';
import signale from 'signale';
import type {z} from 'zod';

import {fromPrismaJson, fromPrismaJsonOptional, toPrismaJson} from '../database/json.js';
import {prisma} from '../database/prisma.js';
import {HttpException} from '../exceptions/index.js';

import {ContactService} from './ContactService.js';
import {EventService} from './EventService.js';
import {NtfyService} from './NtfyService.js';

export type {FilterCondition, FilterGroup, SegmentFilter} from '@plunk/shared';

/**
 * Convert segment name to a URL-safe slug for event names
 * Example: "VIP Customers" -> "vip-customers"
 */
function slugifySegmentName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '') // Remove special characters
    .replace(/\s+/g, '-') // Replace spaces with hyphens
    .replace(/-+/g, '-') // Replace multiple hyphens with single hyphen
    .replace(/^-+|-+$/g, ''); // Remove leading/trailing hyphens
}

/**
 * Limits on expanding untracked dynamic segments referenced by another condition. Each reference
 * is expanded in place, so a chain of segments that each reference the previous one twice would
 * double the query at every level.
 */
const MAX_SEGMENT_NESTING = 5;
const MAX_SEGMENT_EXPANSIONS = 50;

/** State of one condition build: `shared` spans the whole build, `path` is the current branch */
export interface SegmentExpansion {
  shared: {
    /** Referenced segments by id, so each is loaded once however often it is referenced */
    segments: Map<string, Promise<Segment | null>>;
    /** Untracked dynamic segments expanded so far, repeats included */
    expansions: number;
  };
  /** Segments being expanded on this branch, outermost first, to catch cycles */
  path: readonly string[];
}

const newExpansion = (): SegmentExpansion => ({shared: {segments: new Map(), expansions: 0}, path: []});

export class SegmentService {
  /** Member counts are cached and kept up to date by a background job */
  public static async list(projectId: string): Promise<Segment[]> {
    return prisma.segment.findMany({
      where: {projectId},
      orderBy: {createdAt: 'desc'},
    });
  }

  /** The member count is cached and kept up to date by a background job */
  public static async get(projectId: string, segmentId: string): Promise<Segment> {
    const segment = await prisma.segment.findFirst({
      where: {
        id: segmentId,
        projectId,
      },
    });

    if (!segment) {
      throw new HttpException(404, 'Segment not found');
    }

    return segment;
  }

  public static async getContacts(
    projectId: string,
    segmentId: string,
    page = 1,
    pageSize = 20,
  ): Promise<PaginatedResponse<Contact>> {
    const segment = await this.get(projectId, segmentId);
    const skip = (page - 1) * pageSize;

    if (segment.type === 'STATIC') {
      const [memberships, total] = await Promise.all([
        prisma.segmentMembership.findMany({
          where: {segmentId, exitedAt: null},
          include: {contact: true},
          skip,
          take: pageSize,
          orderBy: {enteredAt: 'desc'},
        }),
        prisma.segmentMembership.count({where: {segmentId, exitedAt: null}}),
      ]);

      return {
        data: memberships.map(m => m.contact),
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      };
    }

    const condition = fromPrismaJson<FilterCondition>(segment.condition);
    const where = await this.buildWhereClause(projectId, condition);

    const [contacts, total] = await Promise.all([
      prisma.contact.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: {createdAt: 'desc'},
      }),
      prisma.contact.count({where}),
    ]);

    return {
      data: contacts,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  public static async create(
    projectId: string,
    data: z.infer<typeof SegmentSchemas.create>,
  ): Promise<Segment> {
    const segmentType = data.type ?? 'DYNAMIC';
    let memberCount = 0;
    let conditionJson: Prisma.InputJsonValue | typeof Prisma.JsonNull = Prisma.JsonNull;

    if (segmentType === 'DYNAMIC') {
      if (!data.condition) {
        throw new HttpException(400, 'Condition is required for DYNAMIC segments');
      }
      this.validateCondition(data.condition);

      const where = await this.buildWhereClause(projectId, data.condition);
      memberCount = await prisma.contact.count({where});
      conditionJson = toPrismaJson(data.condition);
    }

    const segment = await prisma.segment.create({
      data: {
        projectId,
        name: data.name,
        description: data.description,
        type: segmentType,
        condition: conditionJson,
        trackMembership: data.trackMembership ?? false,
        memberCount,
      },
      include: {
        project: {
          select: {name: true},
        },
      },
    });

    await NtfyService.notifySegmentCreated(segment.name, segment.project.name, projectId);

    return segment;
  }

  public static async update(
    projectId: string,
    segmentId: string,
    data: z.infer<typeof SegmentSchemas.update>,
  ): Promise<Segment> {
    const existing = await this.get(projectId, segmentId);

    const updateData: Prisma.SegmentUpdateInput = {};

    if (data.name !== undefined) {
      updateData.name = data.name;
    }
    if (data.description !== undefined) {
      updateData.description = data.description;
    }
    if (data.condition !== undefined && existing.type !== 'STATIC') {
      this.validateCondition(data.condition);

      if (this.getReferencedSegmentIds(data.condition).has(segmentId)) {
        throw new HttpException(400, 'A segment cannot reference itself');
      }
      updateData.condition = toPrismaJson(data.condition);

      const where = await this.buildWhereClause(projectId, data.condition);
      updateData.memberCount = await prisma.contact.count({where});
    }
    if (data.trackMembership !== undefined) {
      updateData.trackMembership = data.trackMembership;
    }

    return prisma.segment.update({
      where: {id: segmentId},
      data: updateData,
    });
  }

  public static async delete(projectId: string, segmentId: string): Promise<void> {
    const segment = await prisma.segment.findFirst({
      where: {
        id: segmentId,
        projectId,
      },
      include: {
        project: {
          select: {name: true},
        },
      },
    });

    if (!segment) {
      throw new HttpException(404, 'Segment not found');
    }

    const campaignsUsingSegment = await prisma.campaign.count({
      where: {
        segmentId,
        status: {
          in: ['DRAFT', 'SCHEDULED', 'SENDING'],
        },
      },
    });

    if (campaignsUsingSegment > 0) {
      throw new HttpException(
        409,
        `Cannot delete segment: it is currently used in ${campaignsUsingSegment} active campaign(s). Remove it from campaigns first or wait for them to complete.`,
      );
    }

    // A segment filtered on this one would fail every query once it is gone
    const otherSegments = await prisma.segment.findMany({
      where: {projectId, id: {not: segmentId}},
      select: {name: true, condition: true},
    });
    const referencing = otherSegments.filter(other =>
      this.getReferencedSegmentIds(fromPrismaJsonOptional<FilterCondition>(other.condition)).has(segmentId),
    );

    if (referencing.length > 0) {
      throw new HttpException(
        409,
        `Cannot delete segment: it is used in the filters of ${referencing.map(other => `"${other.name}"`).join(', ')}. Remove it from those segments first.`,
      );
    }

    await prisma.segment.delete({
      where: {id: segmentId},
    });

    await NtfyService.notifySegmentDeleted(segment.name, segment.project.name, projectId);
  }

  /**
   * Refresh segment member count (for background jobs or manual refresh)
   */
  public static async refreshMemberCount(projectId: string, segmentId: string): Promise<number> {
    const segment = await this.get(projectId, segmentId);

    let memberCount: number;

    if (segment.type === 'STATIC') {
      memberCount = await prisma.segmentMembership.count({where: {segmentId, exitedAt: null}});
    } else {
      const condition = fromPrismaJson<FilterCondition>(segment.condition);
      const where = await this.buildWhereClause(projectId, condition);
      memberCount = await prisma.contact.count({where});
    }

    await prisma.segment.update({
      where: {id: segmentId},
      data: {memberCount},
    });

    return memberCount;
  }

  /**
   * Refresh member counts for all segments in a project
   * Should be called by a background job periodically
   */
  public static async refreshAllMemberCounts(projectId: string): Promise<void> {
    const segments = await prisma.segment.findMany({
      where: {projectId},
      select: {id: true, type: true, condition: true},
    });

    // Process in batches to avoid overwhelming the database
    const BATCH_SIZE = 5;
    for (let i = 0; i < segments.length; i += BATCH_SIZE) {
      const batch = segments.slice(i, i + BATCH_SIZE);

      await Promise.all(
        batch.map(async segment => {
          try {
            let memberCount: number;

            if (segment.type === 'STATIC') {
              memberCount = await prisma.segmentMembership.count({
                where: {segmentId: segment.id, exitedAt: null},
              });
            } else {
              const condition = fromPrismaJson<FilterCondition>(segment.condition);
              const where = await this.buildWhereClause(projectId, condition);
              memberCount = await prisma.contact.count({where});
            }

            await prisma.segment.update({
              where: {id: segment.id},
              data: {memberCount},
            });
          } catch (error) {
            signale.error(`Failed to update count for segment ${segment.id}:`, error);
          }
        }),
      );
    }
  }

  public static async addContacts(
    projectId: string,
    segmentId: string,
    emails: string[],
    createMissing = false,
    subscribed = true,
  ): Promise<{added: number; created: number; notFound: string[]}> {
    const segment = await this.get(projectId, segmentId);

    if (segment.type !== 'STATIC') {
      throw new HttpException(400, 'Can only add contacts to STATIC segments');
    }

    // Emails are stored normalized, so look up (and create) on the normalized
    // value. Dedupe first so case-variants in the same request collapse to one.
    const normalizedEmails = [...new Set(emails.map(e => ContactService.normalizeEmail(e)))];

    let contacts = await prisma.contact.findMany({
      where: {
        projectId,
        email: {in: normalizedEmails},
      },
      select: {id: true, email: true},
    });

    let foundEmails = new Set(contacts.map(c => c.email));
    const missing = normalizedEmails.filter(e => !foundEmails.has(e));

    let created = 0;
    if (createMissing && missing.length > 0) {
      await prisma.contact.createMany({
        data: missing.map(email => ({projectId, email, subscribed})),
        skipDuplicates: true,
      });
      created = missing.length;
      // Re-fetch to include newly created contacts
      contacts = await prisma.contact.findMany({
        where: {projectId, email: {in: normalizedEmails}},
        select: {id: true, email: true},
      });
      foundEmails = new Set(contacts.map(c => c.email));
    }

    // Report unmatched addresses using the caller's original input strings.
    const notFound = emails.filter(e => !foundEmails.has(ContactService.normalizeEmail(e)));

    if (contacts.length > 0) {
      // Check for existing memberships (to reactivate vs create new)
      const existingMemberships = await prisma.segmentMembership.findMany({
        where: {segmentId, contactId: {in: contacts.map(c => c.id)}},
        select: {contactId: true},
      });
      const existingIds = new Set(existingMemberships.map(m => m.contactId));

      const newContactIds = contacts.filter(c => !existingIds.has(c.id)).map(c => c.id);
      const reEntryIds = contacts.filter(c => existingIds.has(c.id)).map(c => c.id);

      if (newContactIds.length > 0) {
        await prisma.segmentMembership.createMany({
          data: newContactIds.map(contactId => ({segmentId, contactId, enteredAt: new Date()})),
          skipDuplicates: true,
        });
      }

      if (reEntryIds.length > 0) {
        await prisma.segmentMembership.updateMany({
          where: {segmentId, contactId: {in: reEntryIds}},
          data: {exitedAt: null, enteredAt: new Date()},
        });
      }

      const memberCount = await prisma.segmentMembership.count({where: {segmentId, exitedAt: null}});
      await prisma.segment.update({where: {id: segmentId}, data: {memberCount}});
    }

    return {added: contacts.length, created, notFound};
  }

  public static async removeContacts(
    projectId: string,
    segmentId: string,
    emails: string[],
  ): Promise<{removed: number}> {
    const segment = await this.get(projectId, segmentId);

    if (segment.type !== 'STATIC') {
      throw new HttpException(400, 'Can only remove contacts from STATIC segments');
    }

    const contacts = await prisma.contact.findMany({
      where: {
        projectId,
        email: {in: emails, mode: 'insensitive'},
      },
      select: {id: true},
    });

    if (contacts.length > 0) {
      const contactIds = contacts.map(c => c.id);

      await prisma.segmentMembership.updateMany({
        where: {segmentId, contactId: {in: contactIds}, exitedAt: null},
        data: {exitedAt: new Date()},
      });

      const memberCount = await prisma.segmentMembership.count({where: {segmentId, exitedAt: null}});
      await prisma.segment.update({where: {id: segmentId}, data: {memberCount}});
    }

    return {removed: contacts.length};
  }

  /**
   * Compute or recompute segment membership for all contacts
   */
  public static async computeMembership(
    projectId: string,
    segmentId: string,
  ): Promise<{added: number; removed: number; total: number}> {
    const segment = await this.get(projectId, segmentId);

    if (!segment.trackMembership) {
      throw new HttpException(400, 'Segment does not have membership tracking enabled');
    }

    if (segment.type === 'STATIC') {
      // For static segments, just update the count from memberships — no contact scanning
      const total = await prisma.segmentMembership.count({where: {segmentId, exitedAt: null}});
      await prisma.segment.update({where: {id: segmentId}, data: {memberCount: total}});
      return {added: 0, removed: 0, total};
    }

    const condition = fromPrismaJson<FilterCondition>(segment.condition);
    const where = await this.buildWhereClause(projectId, condition);

    // Get all matching contacts using cursor-based pagination to avoid memory issues
    const BATCH_SIZE = 1000;
    const matchingContactIds = new Set<string>();
    let cursor: string | undefined = undefined;
    let hasMore = true;

    while (hasMore) {
      const contacts: {id: string}[] = await prisma.contact.findMany({
        where,
        select: {id: true},
        take: BATCH_SIZE,
        skip: cursor ? 1 : 0,
        cursor: cursor ? {id: cursor} : undefined,
        orderBy: {id: 'asc'},
      });

      contacts.forEach((c: {id: string}) => matchingContactIds.add(c.id));

      if (contacts.length < BATCH_SIZE) {
        hasMore = false;
      } else {
        const lastContact = contacts[contacts.length - 1];
        cursor = lastContact?.id;
      }
    }

    const currentMemberIds = new Set<string>();
    cursor = undefined;
    hasMore = true;

    while (hasMore) {
      const memberships: {contactId: string}[] = await prisma.segmentMembership.findMany({
        where: {
          segmentId,
          exitedAt: null,
        },
        select: {contactId: true},
        take: BATCH_SIZE,
        skip: cursor ? 1 : 0,
        cursor: cursor ? {contactId_segmentId: {contactId: cursor, segmentId}} : undefined,
        orderBy: {contactId: 'asc'},
      });

      memberships.forEach((m: {contactId: string}) => currentMemberIds.add(m.contactId));

      if (memberships.length < BATCH_SIZE) {
        hasMore = false;
      } else {
        const lastMembership = memberships[memberships.length - 1];
        cursor = lastMembership?.contactId;
      }
    }

    const toAdd = Array.from(matchingContactIds).filter(id => !currentMemberIds.has(id));
    const toRemove = Array.from(currentMemberIds).filter(id => !matchingContactIds.has(id));

    const ADD_BATCH_SIZE = 500;
    for (let i = 0; i < toAdd.length; i += ADD_BATCH_SIZE) {
      const batch = toAdd.slice(i, i + ADD_BATCH_SIZE);

      // Check which contacts already have a membership record (inactive)
      const existingMemberships = await prisma.segmentMembership.findMany({
        where: {
          segmentId,
          contactId: {in: batch},
        },
        select: {contactId: true},
      });

      const existingContactIds = new Set(existingMemberships.map(m => m.contactId));
      const newEntries = batch.filter(id => !existingContactIds.has(id));
      const reEntries = batch.filter(id => existingContactIds.has(id));

      if (newEntries.length > 0) {
        await prisma.segmentMembership.createMany({
          data: newEntries.map(contactId => ({
            segmentId,
            contactId,
            enteredAt: new Date(),
          })),
          skipDuplicates: true,
        });
      }

      if (reEntries.length > 0) {
        await prisma.segmentMembership.updateMany({
          where: {
            segmentId,
            contactId: {in: reEntries},
          },
          data: {
            exitedAt: null,
            enteredAt: new Date(),
          },
        });
      }

      for (const contactId of batch) {
        try {
          const segmentSlug = slugifySegmentName(segment.name);
          const eventName = `segment.${segmentSlug}.entry`;
          await EventService.trackEvent(projectId, eventName, contactId, undefined, {
            segmentId: segment.id,
            segmentName: segment.name,
          });
        } catch (error) {
          signale.error(`[SEGMENT] Failed to track segment entry event for contact ${contactId}:`, error);
        }
      }
    }

    const REMOVE_BATCH_SIZE = 500;
    for (let i = 0; i < toRemove.length; i += REMOVE_BATCH_SIZE) {
      const batch = toRemove.slice(i, i + REMOVE_BATCH_SIZE);

      await prisma.segmentMembership.updateMany({
        where: {
          segmentId,
          contactId: {in: batch},
          exitedAt: null,
        },
        data: {
          exitedAt: new Date(),
        },
      });

      for (const contactId of batch) {
        try {
          const segmentSlug = slugifySegmentName(segment.name);
          const eventName = `segment.${segmentSlug}.exit`;
          await EventService.trackEvent(projectId, eventName, contactId, undefined, {
            segmentId: segment.id,
            segmentName: segment.name,
          });
        } catch (error) {
          signale.error(`[SEGMENT] Failed to track segment exit event for contact ${contactId}:`, error);
        }
      }
    }

    await prisma.segment.update({
      where: {id: segmentId},
      data: {memberCount: matchingContactIds.size},
    });

    signale.info(
      `[SEGMENT] Computed membership for segment ${segmentId}: added ${toAdd.length}, removed ${toRemove.length}, total ${matchingContactIds.size}`,
    );

    return {
      added: toAdd.length,
      removed: toRemove.length,
      total: matchingContactIds.size,
    };
  }

  /**
   * Build a single filter condition. A referenced segment is looked up in the project only.
   */
  public static async buildFilterCondition(
    projectId: string,
    filter: SegmentFilter,
    expansion = newExpansion(),
  ): Promise<Prisma.ContactWhereInput> {
    const {field, operator, value, unit} = filter;

    // Handle segment membership filters (e.g., "segment.<segmentId>")
    if (field.startsWith('segment.')) {
      const segmentId = field.substring(8);

      if (expansion.path.includes(segmentId)) {
        throw new HttpException(400, 'Circular segment reference detected');
      }

      let lookup = expansion.shared.segments.get(segmentId);
      if (!lookup) {
        lookup = Promise.resolve(prisma.segment.findFirst({where: {id: segmentId, projectId}}));
        expansion.shared.segments.set(segmentId, lookup);
      }
      const referencedSegment = await lookup;

      if (!referencedSegment) {
        throw new HttpException(400, `Referenced segment not found: ${segmentId}`);
      }

      if (referencedSegment.type === 'STATIC' || referencedSegment.trackMembership) {
        // Filter through the membership table of static or tracked segments rather than loading
        // the members: a list of ids grows with the segment, and a query stops working past
        // 32,767 bind variables.
        const activeMembership = {segmentId, exitedAt: null};

        if (operator === 'memberOfSegment') {
          return {segmentMemberships: {some: activeMembership}};
        }

        return {segmentMemberships: {none: activeMembership}};
      }

      // For untracked dynamic segments, evaluate the condition recursively
      if (expansion.path.length >= MAX_SEGMENT_NESTING) {
        throw new HttpException(
          400,
          `Segments can reference other segments at most ${MAX_SEGMENT_NESTING} levels deep`,
        );
      }
      if (++expansion.shared.expansions > MAX_SEGMENT_EXPANSIONS) {
        throw new HttpException(
          400,
          `A segment can expand at most ${MAX_SEGMENT_EXPANSIONS} referenced segments, counting repeats`,
        );
      }

      const nestedCondition = fromPrismaJson<FilterCondition>(referencedSegment.condition);
      const nestedWhere = await this.buildConditionClause(projectId, nestedCondition, {
        shared: expansion.shared,
        path: [...expansion.path, segmentId],
      });

      if (operator === 'memberOfSegment') {
        return nestedWhere;
      }

      return {NOT: nestedWhere};
    }

    // Handle event-based filters (e.g., "event.upgrade", "event.purchase")
    if (field.startsWith('event.')) {
      const eventName = field.substring(6); // Remove "event." prefix
      return this.buildEventCondition(eventName, operator, value, unit);
    }

    // Handle email activity filters (e.g., "email.opened", "email.clicked")
    if (field.startsWith('email.')) {
      const activity = field.substring(6); // Remove "email." prefix
      return this.buildEmailActivityCondition(activity, operator, value, unit);
    }

    // Handle JSON field paths (e.g., "data.plan")
    if (field.startsWith('data.')) {
      const jsonPath = field.substring(5); // Remove "data." prefix
      return this.buildJsonFieldCondition(jsonPath, operator, value, unit);
    }

    switch (field) {
      case 'email':
        return this.buildStringFieldCondition('email', operator, value);
      case 'subscribed':
        return this.buildBooleanFieldCondition('subscribed', operator, value);
      case 'createdAt':
      case 'updatedAt':
        return this.buildDateFieldCondition(field, operator, value, unit);
      default:
        throw new HttpException(400, `Unsupported filter field: ${field}`);
    }
  }

  /** The segment ids a condition references directly (`segment.<id>` fields) */
  private static getReferencedSegmentIds(condition: FilterCondition | null | undefined): Set<string> {
    return new Set(
      conditionFilters(condition)
        .filter(filter => filter.field.startsWith('segment.'))
        .map(filter => filter.field.substring('segment.'.length)),
    );
  }

  public static validateCondition(condition: FilterCondition): void {
    if (!condition || typeof condition !== 'object') {
      throw new HttpException(400, 'Condition must be an object');
    }

    if (!condition.logic || !['AND', 'OR'].includes(condition.logic)) {
      throw new HttpException(400, 'Condition logic must be either "AND" or "OR"');
    }

    if (!Array.isArray(condition.groups) || condition.groups.length === 0) {
      throw new HttpException(400, 'Condition must have at least one group');
    }

    for (const group of condition.groups) {
      this.validateGroup(group);
    }
  }

  public static async buildConditionClause(
    projectId: string,
    condition: FilterCondition,
    expansion = newExpansion(),
  ): Promise<Prisma.ContactWhereInput> {
    const groupClauses = await Promise.all(
      condition.groups.map(group => this.buildGroupClause(projectId, group, expansion)),
    );

    if (condition.logic === 'AND') {
      return {AND: groupClauses};
    } else {
      return {OR: groupClauses};
    }
  }

  private static validateGroup(group: FilterGroup): void {
    if (!group || typeof group !== 'object') {
      throw new HttpException(400, 'Group must be an object');
    }

    if (!Array.isArray(group.filters)) {
      throw new HttpException(400, 'Group filters must be an array');
    }

    // Groups can have filters, nested conditions, or both
    const hasFilters = group.filters.length > 0;
    const hasConditions = group.conditions !== undefined;

    if (!hasFilters && !hasConditions) {
      throw new HttpException(400, 'Group must have at least one filter or nested condition');
    }

    for (const filter of group.filters) {
      this.validateFilter(filter);
    }

    if (group.conditions) {
      this.validateCondition(group.conditions);
    }
  }

  private static validateFilter(filter: SegmentFilter): void {
    if (!filter.field) {
      throw new HttpException(400, 'Filter field is required');
    }

    if (!filter.operator) {
      throw new HttpException(400, 'Filter operator is required');
    }

    const operator = filter.operator as (typeof SEGMENT_OPERATORS)[number];
    if (!SEGMENT_OPERATORS.includes(operator)) {
      throw new HttpException(400, `Invalid operator: ${filter.operator}`);
    }

    // Segment membership operators use the segmentId encoded in the field name, no separate value needed
    if ((MEMBERSHIP_OPERATORS as readonly string[]).includes(operator)) {
      if (!filter.field.startsWith('segment.')) {
        throw new HttpException(400, 'memberOfSegment/notMemberOfSegment operators require a segment field (segment.<id>)');
      }
      return;
    }

    if (!VALUELESS_OPERATORS.includes(operator) && filter.value === undefined) {
      throw new HttpException(400, `Operator "${filter.operator}" requires a value`);
    }

    if (DURATION_OPERATORS.includes(operator) && !(filter.unit && DURATION_UNITS.includes(filter.unit))) {
      throw new HttpException(400, `"${filter.operator}" operator requires a unit (days, hours, or minutes)`);
    }
  }

  private static async buildWhereClause(
    projectId: string,
    condition: FilterCondition,
  ): Promise<Prisma.ContactWhereInput> {
    return {
      projectId,
      ...(await this.buildConditionClause(projectId, condition)),
    };
  }

  private static async buildGroupClause(
    projectId: string,
    group: FilterGroup,
    expansion: SegmentExpansion,
  ): Promise<Prisma.ContactWhereInput> {
    const clauses: Prisma.ContactWhereInput[] = [];

    if (group.filters.length > 0) {
      const filterClauses = await Promise.all(
        group.filters.map(filter => this.buildFilterCondition(projectId, filter, expansion)),
      );
      clauses.push(...filterClauses);
    }

    if (group.conditions) {
      clauses.push(await this.buildConditionClause(projectId, group.conditions, expansion));
    }

    // All conditions within a group are combined with AND
    if (clauses.length === 0) {
      return {}; // Empty group returns empty where clause
    }

    if (clauses.length === 1) {
      return clauses[0]!; // Safe to use non-null assertion since we checked length
    }

    return {AND: clauses};
  }

  /**
   * Build condition for JSON fields (stored in contact.data). The rules are written out in
   * @plunk/shared operators.ts; workflow conditions evaluate the same rules in JS.
   */
  private static buildJsonFieldCondition(
    jsonPath: string,
    operator: string,
    value: unknown,
    unit?: DurationUnit,
  ): Prisma.ContactWhereInput {
    const path = jsonPath.split('.');
    // Prisma's query engine panics on an ordering against anything else
    if ((ORDERING_OPERATORS as readonly string[]).includes(operator) && typeof value !== 'number' && typeof value !== 'string') {
      throw new HttpException(400, `"${operator}" compares numbers, text or dates only`);
    }
    // Present with a non-null JSON value (neither DbNull nor JsonNull)
    const exists: Prisma.ContactWhereInput = {
      NOT: {OR: [{data: {path, equals: Prisma.DbNull}}, {data: {path, equals: Prisma.JsonNull}}]},
    };

    const equalsClause = (): Prisma.ContactWhereInput => {
      const day = dayRange(value);
      if (day) {
        return {AND: [{data: {path, gte: day.start}}, {data: {path, lt: day.end}}]};
      }
      return {data: {path, equals: value as Prisma.InputJsonValue}};
    };

    switch (operator) {
      case 'equals':
        return equalsClause();
      case 'notEquals':
        return {AND: [exists, {NOT: equalsClause()}]};
      case 'contains':
        return {data: {path, string_contains: String(value)}};
      case 'notContains':
        return {NOT: {data: {path, string_contains: String(value)}}};
      case 'greaterThan':
        return {data: {path, gt: value as Prisma.InputJsonValue}};
      case 'lessThan':
        return {data: {path, lt: value as Prisma.InputJsonValue}};
      case 'greaterThanOrEqual':
        return {data: {path, gte: value as Prisma.InputJsonValue}};
      case 'lessThanOrEqual':
        return {data: {path, lte: value as Prisma.InputJsonValue}};
      case 'exists':
        return exists;
      case 'notExists':
        return {NOT: exists};
      // Needs ISO 8601 strings: they compare by time as text
      case 'within':
        return {data: {path, gte: this.ago(value, unit).toISOString()}};
      case 'olderThan':
        return {data: {path, lt: this.ago(value, unit).toISOString()}};
      default:
        throw new HttpException(400, `Unsupported operator for JSON field: ${operator}`);
    }
  }

  private static buildStringFieldCondition(field: 'email', operator: string, value: unknown): Prisma.ContactWhereInput {
    // Prisma runs an insensitive `equals` as ILIKE without escaping, so `_` and `%` would act as
    // wildcards. Kept as ILIKE, not `in`, because contacts_email_trgm_idx cannot serve LOWER().
    const literal = String(value).replace(/[\\%_]/g, '\\$&');

    switch (operator) {
      case 'equals':
        return {[field]: {equals: literal, mode: 'insensitive'}};
      case 'notEquals':
        return {NOT: {[field]: {equals: literal, mode: 'insensitive'}}};
      case 'contains':
        return {[field]: {contains: String(value), mode: 'insensitive'}};
      case 'notContains':
        return {NOT: {[field]: {contains: String(value), mode: 'insensitive'}}};
      default:
        throw new HttpException(400, `Unsupported operator for string field: ${operator}`);
    }
  }

  private static buildBooleanFieldCondition(
    field: 'subscribed',
    operator: string,
    value: unknown,
  ): Prisma.ContactWhereInput {
    switch (operator) {
      case 'equals':
        return {[field]: value === true};
      case 'notEquals':
        return {[field]: value !== true};
      default:
        throw new HttpException(400, `Unsupported operator for boolean field: ${operator}`);
    }
  }

  private static buildDateFieldCondition(
    field: 'createdAt' | 'updatedAt',
    operator: string,
    value: unknown,
    unit?: DurationUnit,
  ): Prisma.ContactWhereInput {
    const day = dayRange(value);

    switch (operator) {
      case 'equals':
        if (day) {
          return {AND: [{[field]: {gte: new Date(day.start)}}, {[field]: {lt: new Date(day.end)}}]};
        }
        return {[field]: new Date(value as string | number | Date)};
      case 'notEquals':
        if (day) {
          return {OR: [{[field]: {lt: new Date(day.start)}}, {[field]: {gte: new Date(day.end)}}]};
        }
        return {NOT: {[field]: new Date(value as string | number | Date)}};
      case 'greaterThan':
        return {[field]: {gt: new Date(value as string | number | Date)}};
      case 'lessThan':
        return {[field]: {lt: new Date(value as string | number | Date)}};
      case 'greaterThanOrEqual':
        return {[field]: {gte: new Date(value as string | number | Date)}};
      case 'lessThanOrEqual':
        return {[field]: {lte: new Date(value as string | number | Date)}};
      case 'within':
        return {[field]: {gte: this.ago(value, unit)}};
      case 'olderThan':
        return {[field]: {lt: this.ago(value, unit)}};
      default:
        throw new HttpException(400, `Unsupported operator for date field: ${operator}`);
    }
  }

  /** The moment `value` `unit`s before now */
  private static ago(value: unknown, unit: DurationUnit | undefined): Date {
    if (!unit || !DURATION_UNITS.includes(unit)) {
      throw new HttpException(400, 'A time unit (days, hours, or minutes) is required');
    }
    return new Date(Date.now() - durationToMs(Number(value), unit));
  }

  /** `event.<name>`: whether and when the contact triggered the event */
  private static buildEventCondition(
    eventName: string,
    operator: string,
    value: unknown,
    unit?: DurationUnit,
  ): Prisma.ContactWhereInput {
    return this.buildOccurrenceCondition(
      'events',
      since => ({name: eventName, ...(since && {createdAt: {gte: since}})}),
      operator,
      value,
      unit,
    );
  }

  /** `email.<activity>`: whether and when any email to the contact had the activity */
  private static buildEmailActivityCondition(
    activity: string,
    operator: string,
    value: unknown,
    unit?: DurationUnit,
  ): Prisma.ContactWhereInput {
    const fieldMap: Record<EmailActivity, keyof Email> = {
      open: 'openedAt',
      opened: 'openedAt',
      click: 'clickedAt',
      clicked: 'clickedAt',
      bounce: 'bouncedAt',
      bounced: 'bouncedAt',
      complaint: 'complainedAt',
      complained: 'complainedAt',
      sent: 'sentAt',
      delivery: 'deliveredAt',
      delivered: 'deliveredAt',
    };

    if (!isEmailActivity(activity)) {
      throw new HttpException(400, `Unsupported email activity: ${activity}`);
    }

    const field = fieldMap[activity];

    return this.buildOccurrenceCondition(
      'emails',
      since => ({[field]: since ? {gte: since} : {not: null}}),
      operator,
      value,
      unit,
    );
  }

  /**
   * The activity operators over a contact relation. `occurred(since)` filters the relation's
   * rows to occurrences, at or after `since` when given.
   */
  private static buildOccurrenceCondition(
    relation: 'events' | 'emails',
    occurred: (since?: Date) => object,
    operator: string,
    value: unknown,
    unit?: DurationUnit,
  ): Prisma.ContactWhereInput {
    const some = (since?: Date) => ({[relation]: {some: occurred(since)}}) as Prisma.ContactWhereInput;
    const none = (since?: Date) => ({[relation]: {none: occurred(since)}}) as Prisma.ContactWhereInput;

    switch (operator) {
      case 'triggered':
        return some();
      case 'triggeredWithin':
        return some(this.ago(value, unit));
      case 'triggeredOlderThan':
        // Happened, but not since the cutoff
        return {AND: [some(), none(this.ago(value, unit))]};
      case 'notTriggered':
        return none();
      case 'notTriggeredWithin':
        // Includes contacts that never triggered it
        return none(this.ago(value, unit));
      default:
        throw new HttpException(
          400,
          `Unsupported operator for ${relation === 'events' ? 'event' : 'email activity'} field: ${operator}`,
        );
    }
  }
}
