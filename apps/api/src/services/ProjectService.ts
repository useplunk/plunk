import {prisma} from '../database/prisma.js';
import {redis, wrapRedis} from '../database/redis.js';

import {Keys} from './keys.js';

export class ProjectService {
  public static async id(id: string) {
    return wrapRedis(Keys.Project.id(id), async () => {
      return prisma.project.findUnique({where: {id}});
    });
  }

  /** The project behind a public key, with only what `/v1/track` needs. */
  public static async public(key: string) {
    return wrapRedis(Keys.Project.public(key), async () => {
      return prisma.project.findUnique({
        where: {
          public: key,
        },
        select: {id: true, disabled: true},
      });
    });
  }

  /**
   * Drop every cached copy of a project, so a change to it (disabled, deleted, keys) applies to
   * the next request. The project row is cached by id and by public key, and each secret key's
   * cached auth carries the project's disabled flag.
   */
  public static async invalidate(projectId: string): Promise<void> {
    const project = await prisma.project.findUnique({
      where: {id: projectId},
      select: {public: true, apiKeys: {select: {hash: true}}},
    });

    await redis.del(
      Keys.Project.id(projectId),
      ...(project ? [Keys.Project.public(project.public)] : []),
      ...(project?.apiKeys.map(key => Keys.ApiKey.hash(key.hash)) ?? []),
    );
  }
}
