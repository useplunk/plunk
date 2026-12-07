import {Controller, Delete, Get, Middleware, Post, Put} from '@overnightjs/core';
import {CampaignAudienceType, CampaignStatus, TemplateType} from '@plunk/db';
import {CampaignSchemas, UtilitySchemas} from '@plunk/shared';
import type {CampaignRecipientType} from '@plunk/types';
import type {NextFunction, Request, Response} from 'express';

import {HttpException} from '../exceptions/index.js';
import {requireAuth, requireEmailVerified} from '../middleware/auth.js';
import {requirePermission} from '../middleware/permissions.js';
import {CampaignService} from '../services/CampaignService.js';
import {DomainService} from '../services/DomainService.js';
import {CatchAsync} from '../utils/asyncHandler.js';
import {parseListSort} from '../utils/listSort.js';
import {assertValidTemplateSyntax} from '../utils/templateValidation.js';

@Controller('campaigns')
export class Campaigns {
  /**
   * Create a new campaign
   * POST /campaigns
   */
  @Post('')
  @Middleware([requireAuth, requirePermission('campaigns', 'write'), requireEmailVerified])
  @CatchAsync
  private async create(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {name, description, subject, body, from, fromName, replyTo, type, audienceType, audienceCondition, segmentId} =
      CampaignSchemas.create.parse(req.body);

    if (audienceType === CampaignAudienceType.SEGMENT && !segmentId) {
      throw new HttpException(400, 'Segment ID is required for SEGMENT audience type');
    }

    if (audienceType === CampaignAudienceType.FILTERED && !audienceCondition) {
      throw new HttpException(400, 'Audience condition is required for FILTERED audience type');
    }

    assertValidTemplateSyntax({subject, body});

    await DomainService.verifyEmailDomain(from, auth.projectId, auth.domainRestriction);

    const campaign = await CampaignService.create(auth.projectId, {
      name,
      description,
      subject,
      body,
      from,
      fromName,
      replyTo,
      type,
      audienceType,
      audienceCondition,
      segmentId,
    });

    return res.status(201).json({
      success: true,
      data: campaign,
    });
  }

  /**
   * Get all campaigns for a project
   * GET /campaigns
   *
   * Query params:
   * - page, pageSize: pagination
   * - status: filter by CampaignStatus
   * - search: filter by name/subject/from
   * - archived: 'true' lists the archive instead of the active campaigns (default: false)
   * - sort: name | createdAt | updatedAt (default: createdAt)
   * - dir: asc | desc (default: desc)
   */
  @Get('')
  @Middleware([requireAuth, requirePermission('campaigns', 'read'), requireEmailVerified])
  @CatchAsync
  private async list(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const status = req.query.status as CampaignStatus | undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() || undefined : undefined;
    // Opt-in only: anything other than the literal 'true' lists active campaigns, so a
    // malformed value can never accidentally hide a project's whole campaign list.
    const archived = req.query.archived === 'true';
    const page = parseInt(req.query.page as string) || 1;
    const pageSize = parseInt(req.query.pageSize as string) || 20;
    const sort = parseListSort(req.query.sort, req.query.dir, {field: 'createdAt', direction: 'desc'});

    if (status && !Object.values(CampaignStatus).includes(status)) {
      throw new HttpException(400, 'Invalid status value');
    }

    const result = await CampaignService.list(auth.projectId, {
      status,
      search,
      archived,
      page,
      pageSize,
      sort,
    });

    return res.json(result);
  }

  /**
   * Apply a bulk operation to multiple campaigns at once.
   * POST /campaigns/bulk-update
   *
   * Supports `{ids: string[], delete: true}` for bulk delete and
   * `{ids: string[], archived: boolean}` for bulk archive / restore, one mode per
   * request. The schema is intentionally open-ended so further bulk operations can
   * stack on the same endpoint.
   *
   * Atomicity: the underlying service wraps the ownership check, the status guard
   * (draft-only for delete, not-in-flight for archive), and the write in a single
   * Prisma transaction, so a partially-applied bulk operation is not possible.
   *
   * NOTE: This must be defined BEFORE the :id route to avoid conflicts.
   */
  @Post('bulk-update')
  @Middleware([requireAuth, requirePermission('campaigns', 'write'), requireEmailVerified])
  @CatchAsync
  private async bulkUpdate(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;

    // Let Zod throw on invalid input so the global error handler in app.ts
    // formats it into the standard error envelope, matching the other
    // schema-validated endpoints in this controller.
    const data = CampaignSchemas.bulkUpdate.parse(req.body);

    const result = await CampaignService.bulkUpdate(auth.projectId, data);

    return res.status(200).json(result);
  }

  /**
   * Get a specific campaign
   * GET /campaigns/:id
   */
  @Get(':id')
  @Middleware([requireAuth, requirePermission('campaigns', 'read'), requireEmailVerified])
  @CatchAsync
  private async get(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);

    const campaign = await CampaignService.get(auth.projectId, id!);

    return res.json({
      success: true,
      data: campaign,
    });
  }

  /**
   * Update a campaign
   * PUT /campaigns/:id
   */
  @Put(':id')
  @Middleware([requireAuth, requirePermission('campaigns', 'write'), requireEmailVerified])
  @CatchAsync
  private async update(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);
    const {name, description, subject, body, from, fromName, replyTo, type, audienceType, audienceCondition, segmentId} =
      req.body;

    // Validate audience-specific fields if audienceType is being updated
    if (audienceType === CampaignAudienceType.SEGMENT && segmentId === undefined) {
      throw new HttpException(400, 'Segment ID is required for SEGMENT audience type');
    }

    if (audienceType === CampaignAudienceType.FILTERED && audienceCondition === undefined) {
      throw new HttpException(400, 'Audience condition is required for FILTERED audience type');
    }

    assertValidTemplateSyntax({subject, body});

    if (from) {
      await DomainService.verifyEmailDomain(from, auth.projectId, auth.domainRestriction);
    }

    const campaign = await CampaignService.update(auth.projectId, id!, {
      name,
      description,
      subject,
      body,
      from,
      fromName,
      replyTo,
      type: type as TemplateType | undefined,
      audienceType,
      audienceCondition,
      segmentId,
    });

    return res.json({
      success: true,
      data: campaign,
    });
  }

  /**
   * Delete a campaign
   * DELETE /campaigns/:id
   */
  @Delete(':id')
  @Middleware([requireAuth, requirePermission('campaigns', 'write'), requireEmailVerified])
  @CatchAsync
  private async delete(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);

    await CampaignService.delete(auth.projectId, id!);

    return res.json({
      success: true,
      message: 'Campaign deleted successfully',
    });
  }

  /**
   * Duplicate a campaign
   * POST /campaigns/:id/duplicate
   */
  @Post(':id/duplicate')
  @Middleware([requireAuth, requirePermission('campaigns', 'write'), requireEmailVerified])
  @CatchAsync
  private async duplicate(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);

    const campaign = await CampaignService.duplicate(auth.projectId, id!, auth.domainRestriction);

    return res.status(201).json({
      success: true,
      data: campaign,
      message: 'Campaign duplicated successfully',
    });
  }

  /**
   * Archive a campaign, hiding it from the default campaign list.
   * POST /campaigns/:id/archive
   *
   * Reversible and lossless: nothing about the campaign's status, stats or emails
   * changes, and GET /campaigns/:id keeps returning it. Rejected with a 400 for
   * SCHEDULED and SENDING campaigns, which still need attention.
   */
  @Post(':id/archive')
  @Middleware([requireAuth, requirePermission('campaigns', 'write'), requireEmailVerified])
  @CatchAsync
  private async archive(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);

    const campaign = await CampaignService.setArchived(auth.projectId, id!, true);

    return res.json({
      success: true,
      data: campaign,
      message: 'Campaign archived successfully',
    });
  }

  /**
   * Restore an archived campaign back to the default list.
   * POST /campaigns/:id/unarchive
   */
  @Post(':id/unarchive')
  @Middleware([requireAuth, requirePermission('campaigns', 'write'), requireEmailVerified])
  @CatchAsync
  private async unarchive(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);

    const campaign = await CampaignService.setArchived(auth.projectId, id!, false);

    return res.json({
      success: true,
      data: campaign,
      message: 'Campaign restored successfully',
    });
  }

  /**
   * Send or schedule a campaign
   * POST /campaigns/:id/send
   */
  @Post(':id/send')
  @Middleware([requireAuth, requirePermission('campaigns', 'write'), requireEmailVerified])
  @CatchAsync
  private async send(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);
    const scheduledFor = req.body?.scheduledFor;

    let scheduledDate: Date | undefined;
    if (scheduledFor) {
      scheduledDate = new Date(scheduledFor);

      if (isNaN(scheduledDate.getTime())) {
        throw new HttpException(400, 'Invalid scheduledFor date format');
      }
    }

    const campaign = await CampaignService.send(auth.projectId, id!, scheduledDate, {
      apiKeyId: auth.apiKeyId,
      domainRestriction: auth.domainRestriction,
    });

    return res.json({
      success: true,
      data: campaign,
      message: scheduledDate ? `Campaign scheduled for ${scheduledDate.toISOString()}` : 'Campaign is being sent',
    });
  }

  /**
   * Cancel a campaign
   * POST /campaigns/:id/cancel
   *
   * A campaign that had not sent anything returns to DRAFT rather than CANCELLED --
   * see `CampaignService.cancel`. When it was stopped mid-send that revert is
   * asynchronous, so the response carries `revertPending` and the campaign is still
   * CANCELLED here; the client polls for the promotion rather than being told a draft
   * exists before it does.
   */
  @Post(':id/cancel')
  @Middleware([requireAuth, requirePermission('campaigns', 'write'), requireEmailVerified])
  @CatchAsync
  private async cancel(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);

    const {campaign, revertPending} = await CampaignService.cancel(auth.projectId, id!);

    return res.json({
      success: true,
      data: campaign,
      revertPending,
      message: revertPending
        ? 'Campaign stopped before any email was sent; it returns to draft once its unsent emails are cleared'
        : campaign.status === CampaignStatus.DRAFT
          ? 'Campaign stopped before any email was sent and returned to draft'
          : 'Campaign cancelled successfully',
    });
  }

  /**
   * Get campaign statistics
   * GET /campaigns/:id/stats
   */
  @Get(':id/stats')
  @Middleware([requireAuth, requirePermission('campaigns', 'read'), requireEmailVerified])
  @CatchAsync
  private async stats(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);

    const stats = await CampaignService.getStats(auth.projectId, id!);

    return res.json({
      success: true,
      data: stats,
    });
  }

  /**
   * List the recipients a campaign lost to a bounce, a spam complaint or an opt-out.
   * GET /campaigns/:id/recipients?type=bounced|complained|unsubscribed&cursor=&limit=
   *
   * Cursor-paginated rather than offset-paginated: a campaign can carry tens of
   * thousands of bounces, and OFFSET would make each page cost more than the last.
   * `total` comes off the campaign row, so it always matches the figure on the results
   * panel that this list is opened from.
   */
  @Get(':id/recipients')
  @Middleware([requireAuth, requirePermission('campaigns', 'read'), requireEmailVerified])
  @CatchAsync
  private async recipients(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);

    const type: CampaignRecipientType =
      req.query.type === 'complained' || req.query.type === 'unsubscribed' ? req.query.type : 'bounced';
    // Capped at 100 for the same reason every other list here is: one page is what a
    // reader can look at, and an uncapped limit turns a cheap range scan into a way to
    // pull a campaign's whole bounce list in one request.
    const limit = Math.min(Number.parseInt(req.query.limit as string, 10) || 50, 100);
    const cursor = req.query.cursor as string | undefined;

    const result = await CampaignService.listRecipients(auth.projectId, id!, type, {limit, cursor});

    return res.json({success: true, ...result});
  }

  /**
   * Send a test email for a campaign
   * POST /campaigns/:id/test
   */
  @Post(':id/test')
  @Middleware([
    requireAuth,
    requirePermission('campaigns', 'write'),
    requirePermission('emails', 'write'),
    requireEmailVerified,
  ])
  @CatchAsync
  private async sendTest(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);
    const {email} = CampaignSchemas.sendTest.parse(req.body);

    await CampaignService.sendTest(auth.projectId, id!, email, auth.domainRestriction);

    return res.json({
      success: true,
      message: `Test email sent to ${email}`,
    });
  }
}
