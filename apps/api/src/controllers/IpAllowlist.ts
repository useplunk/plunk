import {Controller, Delete, Get, Middleware, Patch, Post} from '@overnightjs/core';
import {IpAllowlistSchemas, UtilitySchemas} from '@plunk/shared';
import {isJwtAuth} from '@plunk/types';
import type {AuthResponse} from '@plunk/types';
import type {NextFunction, Request, Response} from 'express';

import {prisma} from '../database/prisma.js';
import {BadRequest, ConflictError, NotAllowed, NotFound} from '../exceptions/index.js';
import {requireAuth, requireEmailVerified} from '../middleware/auth.js';
import {IpAllowlistService} from '../services/IpAllowlistService.js';
import {MembershipService} from '../services/MembershipService.js';
import {CatchAsync} from '../utils/asyncHandler.js';

/**
 * Per-project IP allowlist for secret API keys and SMTP credentials.
 *
 * Management is dashboard-only: an API key must not be able to add its own IP
 * to the allowlist. Public keys and dashboard sessions are never restricted.
 */
@Controller('ip-allowlist')
export class IpAllowlist {
  /**
   * Get the allowlist and whether enforcement is on
   */
  @Get('project/:projectId')
  @Middleware([requireAuth, requireEmailVerified])
  @CatchAsync
  public async getSettings(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {projectId} = IpAllowlistSchemas.projectId.parse(req.params);

    this.requireDashboard(auth);
    this.requireMatchingProject(auth, projectId);

    const settings = await IpAllowlistService.settings(projectId);

    if (!settings) {
      throw new NotFound('Project');
    }

    return res.status(200).json(settings);
  }

  /**
   * Add an IP address or CIDR range. Does not enable enforcement by itself.
   */
  @Post('')
  @Middleware([requireAuth, requireEmailVerified])
  @CatchAsync
  public async addEntry(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {projectId, cidr, description} = IpAllowlistSchemas.create.parse(req.body);

    const userId = this.requireDashboard(auth);
    this.requireMatchingProject(auth, projectId);
    await MembershipService.requireAdminAccess(userId, projectId);

    try {
      const entry = await prisma.ipAllowlistEntry.create({
        data: {
          projectId,
          cidr,
          description,
        },
      });

      await IpAllowlistService.invalidate(projectId);

      return res.status(201).json(entry);
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'P2002') {
        throw new ConflictError('That IP address or range is already on the allowlist');
      }

      throw error;
    }
  }

  /**
   * Turn enforcement on or off
   */
  @Patch('project/:projectId')
  @Middleware([requireAuth, requireEmailVerified])
  @CatchAsync
  public async updateSettings(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {projectId} = IpAllowlistSchemas.projectId.parse(req.params);
    const {enabled} = IpAllowlistSchemas.update.parse(req.body);

    const userId = this.requireDashboard(auth);
    this.requireMatchingProject(auth, projectId);
    await MembershipService.requireAdminAccess(userId, projectId);

    let updated: {ipWhitelistingEnabled: boolean};

    if (enabled) {
      updated = await prisma.$transaction(async tx => {
        // Same project lock as removal, so enabling cannot race with a delete
        // that empties the list between the count and the update.
        await tx.$queryRaw`SELECT "id" FROM "projects" WHERE "id" = ${projectId} FOR UPDATE`;

        const entries = await tx.ipAllowlistEntry.count({where: {projectId}});

        if (entries === 0) {
          throw new BadRequest('Add at least one IP address or CIDR range before enabling IP whitelisting');
        }

        return tx.project.update({
          where: {id: projectId},
          data: {ipWhitelistingEnabled: true},
          select: {ipWhitelistingEnabled: true},
        });
      });
    } else {
      updated = await prisma.project.update({
        where: {id: projectId},
        data: {ipWhitelistingEnabled: false},
        select: {ipWhitelistingEnabled: true},
      });
    }

    await IpAllowlistService.invalidate(projectId);

    return res.status(200).json({enabled: updated.ipWhitelistingEnabled});
  }

  /**
   * Remove an entry. The last entry cannot be removed while enforcement is on,
   * because that would silently lock every API client out.
   */
  @Delete(':id')
  @Middleware([requireAuth, requireEmailVerified])
  @CatchAsync
  public async removeEntry(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);

    const userId = this.requireDashboard(auth);

    const entry = await prisma.ipAllowlistEntry.findUnique({where: {id}});

    if (!entry || entry.projectId !== auth.projectId) {
      throw new NotFound('IP allowlist entry');
    }

    await MembershipService.requireAdminAccess(userId, entry.projectId);

    try {
      await prisma.$transaction(async tx => {
        // Serialize removals for this project. Without the lock two concurrent
        // deletes can both see two entries and leave an enabled project empty.
        await tx.$queryRaw`SELECT "id" FROM "projects" WHERE "id" = ${entry.projectId} FOR UPDATE`;

        const project = await tx.project.findUnique({
          where: {id: entry.projectId},
          select: {ipWhitelistingEnabled: true},
        });

        if (project?.ipWhitelistingEnabled) {
          const entries = await tx.ipAllowlistEntry.count({where: {projectId: entry.projectId}});

          if (entries <= 1) {
            throw new BadRequest('Disable IP whitelisting before removing the last entry');
          }
        }

        await tx.ipAllowlistEntry.delete({where: {id}});
      });
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'P2025') {
        throw new NotFound('IP allowlist entry');
      }

      throw error;
    }

    await IpAllowlistService.invalidate(entry.projectId);

    return res.status(200).json({success: true});
  }

  /**
   * An API key must not manage the list that restricts API keys, so these
   * endpoints require a signed-in user.
   */
  private requireDashboard(auth: AuthResponse): string {
    if (!isJwtAuth(auth)) {
      throw new NotAllowed('IP whitelisting can only be managed from the dashboard');
    }

    return auth.userId;
  }

  /**
   * The X-Project-Id header (validated by requireAuth) must identify the same
   * project as the URL, so a session cannot be pointed at another project.
   */
  private requireMatchingProject(auth: AuthResponse, projectId: string): void {
    if (auth.projectId !== projectId) {
      throw new NotAllowed('The project in the URL does not match the active project');
    }
  }
}
