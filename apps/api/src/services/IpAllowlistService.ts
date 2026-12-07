import type {IpAllowlistEntry} from '@plunk/db';
import {isIpAllowed} from '@plunk/shared';

import {prisma} from '../database/prisma.js';
import {redis, wrapRedis} from '../database/redis.js';
import {Keys} from './keys.js';

export interface IpAllowlistSettings {
  enabled: boolean;
  entries: IpAllowlistEntry[];
}

interface CachedIpAllowlist {
  enabled: boolean;
  cidrs: string[];
}

export class IpAllowlistService {
  /**
   * Current settings for the dashboard. Fresh from the database so an owner
   * always sees what is stored, not a cache entry a mutation just replaced.
   */
  public static async settings(projectId: string): Promise<IpAllowlistSettings | null> {
    const project = await prisma.project.findUnique({
      where: {id: projectId},
      select: {
        ipWhitelistingEnabled: true,
        ipAllowlist: {
          orderBy: {createdAt: 'asc'},
        },
      },
    });

    if (!project) {
      return null;
    }

    return {
      enabled: project.ipWhitelistingEnabled,
      entries: project.ipAllowlist,
    };
  }

  /**
   * Enforcement state for a project. Cached because this runs on every
   * secret-key request; mutations invalidate the key. Keeping the flag in this
   * cache rather than reading it from the cached Project row means toggling the
   * feature takes effect immediately on every instance.
   */
  public static async config(projectId: string): Promise<CachedIpAllowlist> {
    return wrapRedis<CachedIpAllowlist>(Keys.IpAllowlist.project(projectId), async () => {
      const project = await prisma.project.findUnique({
        where: {id: projectId},
        select: {
          ipWhitelistingEnabled: true,
          ipAllowlist: {
            select: {cidr: true},
            orderBy: {createdAt: 'asc'},
          },
        },
      });

      return {
        enabled: project?.ipWhitelistingEnabled ?? false,
        cidrs: project?.ipAllowlist.map(entry => entry.cidr) ?? [],
      };
    });
  }

  /**
   * Whether a request from `ip` may use the project's secret API key or SMTP
   * credentials. Projects with the feature off allow everything; projects with
   * no entries deny everything once enabled, which fails closed if an entry is
   * removed while the toggle is on.
   */
  public static async isRequestAllowed(projectId: string, ip: string | undefined): Promise<boolean> {
    const config = await this.config(projectId);

    if (!config.enabled) {
      return true;
    }

    // The shared matcher treats an empty list as "no restriction", which is the
    // right default for callers that never configured the feature. Here the
    // toggle is on, so an empty list means the allowlist was emptied outside
    // the dashboard (for example by a migration): deny rather than open up.
    if (config.cidrs.length === 0) {
      return false;
    }

    return isIpAllowed(ip, config.cidrs);
  }

  public static async invalidate(projectId: string): Promise<void> {
    await redis.del(Keys.IpAllowlist.project(projectId));
  }
}
