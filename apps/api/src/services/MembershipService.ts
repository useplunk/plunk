import type {Membership} from '@plunk/db';
import {sendPlatformEmail} from '@plunk/email';
import type {MemberWithEmail} from '@plunk/types';
import type {ReactElement} from 'react';
import signale from 'signale';

import {prisma} from '../database/prisma.js';
import {redis, REDIS_ONE_MINUTE, wrapRedis} from '../database/redis.js';
import {HttpException} from '../exceptions/index.js';
import {Keys} from './keys.js';

export interface DisabledProjectInfo {
  hasDisabledProject: boolean;
  disabledProjectNames: string[];
}

export interface OwnerInfo {
  userId: string;
  email: string;
}

const FIVE_MINUTES_IN_SECONDS = 5 * 60;

export class MembershipService {
  /**
   * Check if user has any access to a project (any role)
   * CACHED (1 min TTL) - called on every authenticated request
   */
  public static async hasAccess(userId: string, projectId: string): Promise<boolean> {
    return wrapRedis(
      Keys.Membership.access(userId, projectId),
      async () => {
        const membership = await prisma.membership.findUnique({
          where: {
            userId_projectId: {
              userId,
              projectId,
            },
          },
        });
        return membership !== null;
      },
      REDIS_ONE_MINUTE,
    );
  }

  /**
   * Check if user has admin or owner access to a project
   * CACHED (1 min TTL) - called before write operations
   */
  public static async hasAdminAccess(userId: string, projectId: string): Promise<boolean> {
    return wrapRedis(
      Keys.Membership.admin(userId, projectId),
      async () => {
        const membership = await prisma.membership.findFirst({
          where: {
            userId,
            projectId,
            role: {
              in: ['ADMIN', 'OWNER'],
            },
          },
        });
        return membership !== null;
      },
      REDIS_ONE_MINUTE,
    );
  }

  /**
   * Get user's membership with role info
   * CACHED (1 min TTL) - returns full membership or null
   */
  public static async getMembership(userId: string, projectId: string): Promise<Membership | null> {
    return wrapRedis(
      Keys.Membership.full(userId, projectId),
      async () => {
        return prisma.membership.findUnique({
          where: {
            userId_projectId: {
              userId,
              projectId,
            },
          },
        });
      },
      REDIS_ONE_MINUTE,
    );
  }

  public static async requireAccess(userId: string, projectId: string): Promise<Membership> {
    const membership = await this.getMembership(userId, projectId);

    if (!membership) {
      throw new HttpException(404, 'Project not found or you do not have access');
    }

    return membership;
  }

  public static async requireAdminAccess(userId: string, projectId: string): Promise<Membership> {
    const membership = await this.getMembership(userId, projectId);

    if (!membership) {
      throw new HttpException(404, 'Project not found or you do not have access');
    }

    if (membership.role !== 'ADMIN' && membership.role !== 'OWNER') {
      throw new HttpException(403, 'Insufficient permissions. Admin or owner access required.');
    }

    return membership;
  }

  /**
   * Get all members of a project with user info
   * NOT CACHED - returns fresh data for member management UI
   */
  public static async getMembers(projectId: string): Promise<MemberWithEmail[]> {
    const memberships = await prisma.membership.findMany({
      where: {
        projectId,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    return memberships.map(m => ({
      userId: m.userId,
      email: m.user.email,
      role: m.role,
      createdAt: m.createdAt,
    }));
  }

  /**
   * Email every member of a project. Never throws: a notification that fails to send must not
   * undo or interrupt the change it reports.
   */
  public static async emailMembers(projectId: string, subject: string, template: ReactElement): Promise<void> {
    try {
      const members = await this.getMembers(projectId);
      await Promise.all(members.map(member => sendPlatformEmail(member.email, subject, template)));
    } catch (error) {
      signale.error(`[MEMBERS] Failed to email the members of project ${projectId} (${subject}):`, error);
    }
  }

  /**
   * Get project owner
   * CACHED (5 min TTL) - owner rarely changes
   */
  public static async getOwner(projectId: string): Promise<OwnerInfo> {
    return wrapRedis(
      Keys.Membership.owner(projectId),
      async () => {
        const ownerMembership = await prisma.membership.findFirst({
          where: {
            projectId,
            role: 'OWNER',
          },
          include: {
            user: {
              select: {
                id: true,
                email: true,
              },
            },
          },
        });

        if (!ownerMembership) {
          throw new HttpException(404, 'Project owner not found');
        }

        return {
          userId: ownerMembership.userId,
          email: ownerMembership.user.email,
        };
      },
      FIVE_MINUTES_IN_SECONDS,
    );
  }

  public static async addMember(projectId: string, userId: string, role: 'ADMIN' | 'MEMBER'): Promise<Membership> {
    const existingMembership = await prisma.membership.findUnique({
      where: {
        userId_projectId: {
          userId,
          projectId,
        },
      },
    });

    if (existingMembership) {
      throw new HttpException(409, 'User is already a member of this project');
    }

    const newMembership = await prisma.membership.create({
      data: {
        userId,
        projectId,
        role,
      },
    });

    await this.invalidateCache(projectId, userId);

    return newMembership;
  }

  public static async updateRole(projectId: string, userId: string, newRole: 'ADMIN' | 'MEMBER'): Promise<Membership> {
    const existingMembership = await prisma.membership.findUnique({
      where: {
        userId_projectId: {
          userId,
          projectId,
        },
      },
    });

    if (!existingMembership) {
      throw new HttpException(404, 'Membership not found');
    }

    if (existingMembership.role === 'OWNER') {
      throw new HttpException(403, 'Cannot change the role of the project owner');
    }

    const updatedMembership = await prisma.membership.update({
      where: {
        userId_projectId: {
          userId,
          projectId,
        },
      },
      data: {
        role: newRole,
      },
    });

    await this.invalidateCache(projectId, userId);

    return updatedMembership;
  }

  public static async removeMember(projectId: string, userId: string): Promise<void> {
    const existingMembership = await prisma.membership.findUnique({
      where: {
        userId_projectId: {
          userId,
          projectId,
        },
      },
    });

    if (!existingMembership) {
      throw new HttpException(404, 'Membership not found');
    }

    if (existingMembership.role === 'OWNER') {
      throw new HttpException(403, 'Cannot remove the project owner');
    }

    await prisma.membership.delete({
      where: {
        userId_projectId: {
          userId,
          projectId,
        },
      },
    });

    await this.invalidateCache(projectId, userId);
  }

  /**
   * Check if user is member of any disabled project
   * NOT CACHED - security-critical check
   */
  public static async userHasDisabledProject(userId: string): Promise<DisabledProjectInfo> {
    const disabledMemberships = await prisma.membership.findMany({
      where: {
        userId,
        project: {
          disabled: true,
        },
      },
      include: {
        project: {
          select: {
            name: true,
          },
        },
      },
    });

    return {
      hasDisabledProject: disabledMemberships.length > 0,
      disabledProjectNames: disabledMemberships.map(m => m.project.name),
    };
  }

  private static async invalidateCache(projectId: string, userId?: string): Promise<void> {
    const keysToDelete: string[] = [];

    if (userId) {
      keysToDelete.push(
        Keys.Membership.access(userId, projectId),
        Keys.Membership.admin(userId, projectId),
        Keys.Membership.full(userId, projectId),
      );
    }

    keysToDelete.push(Keys.Membership.owner(projectId));

    if (keysToDelete.length > 0) {
      await redis.del(...keysToDelete);
    }
  }
}
