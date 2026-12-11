import type {Event} from '@plunk/db';
import {Prisma} from '@plunk/db';
import type {FilterCondition, FilterGroup} from '@plunk/types';
import {toPrismaJson} from '@plunk/types';

import {prisma} from '../database/prisma.js';

import {decodePayload} from './templateVariables.js';
import {WorkflowTriggerService} from './WorkflowTriggerService.js';

export class EventService {
  public static async trackEvent(
    projectId: string,
    eventName: string,
    contactId?: string,
    emailId?: string,
    data?: Record<string, unknown>,
  ): Promise<Event> {
    // Stored and passed on decoded: a workflow reads `{{orderId}}`, not its wrapper
    data = data && decodePayload(data);

    const event = await prisma.event.create({
      data: {
        projectId,
        contactId,
        emailId,
        name: eventName,
        data: data ? toPrismaJson(data) : undefined,
      },
    });

    await WorkflowTriggerService.onEvent(projectId, eventName, contactId, data);

    return event;
  }

  public static async getContactEvents(projectId: string, contactId: string, limit = 50): Promise<Event[]> {
    return prisma.event.findMany({
      where: {
        projectId,
        contactId,
      },
      orderBy: {createdAt: 'desc'},
      take: limit,
    });
  }

  public static async getProjectEvents(projectId: string, eventName?: string, limit = 100): Promise<Event[]> {
    return prisma.event.findMany({
      where: {
        projectId,
        ...(eventName ? {name: eventName} : {}),
      },
      orderBy: {createdAt: 'desc'},
      take: limit,
      include: {
        contact: {
          select: {
            email: true,
          },
        },
      },
    });
  }

  public static async getEventStats(projectId: string, startDate?: Date, endDate?: Date) {
    const where: Prisma.EventWhereInput = {
      projectId,
      ...(startDate || endDate
        ? {
            createdAt: {
              ...(startDate ? {gte: startDate} : {}),
              ...(endDate ? {lte: endDate} : {}),
            },
          }
        : {}),
    };

    const events = await prisma.event.groupBy({
      by: ['name'],
      where,
      _count: true,
      orderBy: {
        _count: {
          name: 'desc',
        },
      },
    });

    return events.map(e => ({
      name: e.name,
      count: e._count,
    }));
  }

  public static async getUniqueEventNames(projectId: string): Promise<string[]> {
    const events = await prisma.event.groupBy({
      by: ['name'],
      where: {projectId},
      orderBy: {
        _count: {
          name: 'desc',
        },
      },
    });

    return events.map(e => e.name);
  }

  /**
   * Get available event data fields for a specific event name
   * Analyzes actual event data to discover which fields are present
   * This is optimized for large datasets - only samples recent events
   */
  public static async getAvailableEventFields(projectId: string, eventName?: string): Promise<string[]> {
    // Query recent events to discover data fields (limit to 100 for performance)
    const events = await prisma.event.findMany({
      where: {
        projectId,
        ...(eventName ? {name: eventName} : {}),
        data: {
          not: Prisma.DbNull,
        },
      },
      select: {
        data: true,
      },
      orderBy: {createdAt: 'desc'},
      take: 100, // Sample recent events for performance
    });

    const fieldSet = new Set<string>();

    for (const event of events) {
      if (event.data && typeof event.data === 'object' && !Array.isArray(event.data)) {
        const data = event.data as Record<string, unknown>;
        for (const key of Object.keys(data)) {
          fieldSet.add(`event.${key}`);
        }
      }
    }

    return Array.from(fieldSet).sort();
  }

  /**
   * Check if an event is used in any segments or workflows
   * Returns usage information including which segments/workflows use the event
   */
  public static async getEventUsage(
    projectId: string,
    eventName: string,
  ): Promise<{
    usedInSegments: Array<{id: string; name: string}>;
    usedInWorkflows: Array<{id: string; name: string}>;
    totalCount: number;
    uniqueContacts: number;
    canDelete: boolean;
  }> {
    const segments = await prisma.segment.findMany({
      where: {projectId},
      select: {id: true, name: true, condition: true},
    });

    const usedInSegments = segments.filter(segment => {
      const condition = segment.condition as FilterCondition | null;
      return this.eventUsedInCondition(eventName, condition);
    });

    const workflows = await prisma.workflow.findMany({
      where: {
        projectId,
        OR: [
          {
            triggerType: 'EVENT',
            triggerConfig: {
              path: ['eventName'],
              equals: eventName,
            },
          },
        ],
      },
      select: {id: true, name: true},
    });

    // Also check workflow steps that wait for events
    const workflowStepsWithEvent = await prisma.workflowStep.findMany({
      where: {
        workflow: {projectId},
        type: 'WAIT_FOR_EVENT',
        config: {
          path: ['eventName'],
          equals: eventName,
        },
      },
      include: {
        workflow: {
          select: {id: true, name: true},
        },
      },
    });

    const usedInWorkflows = [...workflows, ...workflowStepsWithEvent.map(step => step.workflow)].reduce(
      (acc, workflow) => {
        // Deduplicate by id
        if (!acc.find((w: {id: string; name: string}) => w.id === workflow.id)) {
          acc.push(workflow);
        }
        return acc;
      },
      [] as Array<{id: string; name: string}>,
    );

    const [totalCount, uniqueContacts] = await Promise.all([
      prisma.event.count({
        where: {projectId, name: eventName},
      }),
      prisma.event
        .groupBy({
          by: ['contactId'],
          where: {projectId, name: eventName, contactId: {not: null}},
        })
        .then(results => results.length),
    ]);

    const canDelete = usedInSegments.length === 0 && usedInWorkflows.length === 0;

    return {
      usedInSegments,
      usedInWorkflows,
      totalCount,
      uniqueContacts,
      canDelete,
    };
  }

  /**
   * Delete all events with a specific name
   * WARNING: This is destructive and cannot be undone
   * Should only be called after verifying the event is not in use
   */
  public static async deleteEvent(projectId: string, eventName: string): Promise<{deletedCount: number}> {
    if (this.isReservedEvent(eventName)) {
      throw new Error(`Cannot delete reserved system event: ${eventName}`);
    }

    const usage = await this.getEventUsage(projectId, eventName);
    if (!usage.canDelete) {
      throw new Error(
        `Cannot delete event: used in ${usage.usedInSegments.length} segment(s) and ${usage.usedInWorkflows.length} workflow(s)`,
      );
    }

    const result = await prisma.event.deleteMany({
      where: {
        projectId,
        name: eventName,
      },
    });

    return {deletedCount: result.count};
  }

  /**
   * Check if an event name is reserved for system use
   * Reserved patterns:
   * - email.* (email.sent, email.delivery, email.open, email.click, email.bounce, email.complaint)
   * - contact.subscribed, contact.unsubscribed
   * - segment.*.entry, segment.*.exit
   */
  public static isReservedEvent(eventName: string): boolean {
    if (eventName.startsWith('email.')) {
      return true;
    }

    if (eventName === 'contact.subscribed' || eventName === 'contact.unsubscribed') {
      return true;
    }

    if (eventName.startsWith('segment.') && (eventName.endsWith('.entry') || eventName.endsWith('.exit'))) {
      return true;
    }

    return false;
  }

  private static eventUsedInCondition(eventName: string, condition: FilterCondition | null): boolean {
    if (!condition || typeof condition !== 'object') {
      return false;
    }

    if (Array.isArray(condition.groups)) {
      for (const group of condition.groups) {
        if (this.eventUsedInGroup(eventName, group)) {
          return true;
        }
      }
    }

    return false;
  }

  private static eventUsedInGroup(eventName: string, group: FilterGroup): boolean {
    if (!group || typeof group !== 'object') {
      return false;
    }

    if (Array.isArray(group.filters)) {
      for (const filter of group.filters) {
        // Event filters use field name like "event.eventName"
        if (filter.field === `event.${eventName}`) {
          return true;
        }
      }
    }

    if (group.conditions) {
      return this.eventUsedInCondition(eventName, group.conditions);
    }

    return false;
  }
}
