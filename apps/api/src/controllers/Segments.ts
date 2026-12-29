import {SegmentSchemas} from '@plunk/shared';
import type {NextFunction, Request, Response} from 'express';
import {HttpException} from '../exceptions/index.js';
import {requireAuth, requireEmailVerified} from '../middleware/auth.js';
import {requirePermission} from '../middleware/permissions.js';
import {SegmentService} from '../services/SegmentService.js';
import {CatchAsync} from '../utils/asyncHandler.js';
import {parseIntParam} from '../utils/intParam.js';
import {Controller, Delete, Get, Middleware, Patch, Post} from '../utils/routing.js';

@Controller('segments')
export class Segments {
  /**
   * GET /segments
   * List all segments for the authenticated project
   */
  @Get('')
  @Middleware([requireAuth, requirePermission('segments', 'read'), requireEmailVerified])
  @CatchAsync
  public async list(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;

    const segments = await SegmentService.list(auth.projectId);

    return res.status(200).json(segments);
  }

  /**
   * GET /segments/:id
   * Get a specific segment by ID with member count
   */
  @Get(':id')
  @Middleware([requireAuth, requirePermission('segments', 'read'), requireEmailVerified])
  @CatchAsync
  public async get(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = req.params.id as string;

    if (!segmentId) {
      throw new HttpException(400, 'Segment ID is required');
    }

    const segment = await SegmentService.get(auth.projectId, segmentId);

    return res.status(200).json(segment);
  }

  /**
   * GET /segments/:id/contacts
   * Get contacts that match a segment's filters
   */
  @Get(':id/contacts')
  @Middleware([requireAuth, requirePermission('segments', 'read'), requireEmailVerified])
  @CatchAsync
  public async getContacts(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = req.params.id as string;
    const page = parseIntParam(req.query.page, {default: 1});
    const pageSize = parseIntParam(req.query.pageSize, {default: 20, max: 100});

    if (!segmentId) {
      throw new HttpException(400, 'Segment ID is required');
    }

    const result = await SegmentService.getContacts(auth.projectId, segmentId, page, pageSize);

    return res.status(200).json(result);
  }

  /**
   * POST /segments
   * Create a new segment
   */
  @Post('')
  @Middleware([requireAuth, requirePermission('segments', 'write'), requireEmailVerified])
  @CatchAsync
  public async create(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segment = await SegmentService.create(auth.projectId, SegmentSchemas.create.parse(req.body ?? {}));

    return res.status(201).json(segment);
  }

  /**
   * PATCH /segments/:id
   * Update a segment
   */
  @Patch(':id')
  @Middleware([requireAuth, requirePermission('segments', 'write'), requireEmailVerified])
  @CatchAsync
  public async update(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = req.params.id as string;

    if (!segmentId) {
      throw new HttpException(400, 'Segment ID is required');
    }

    const segment = await SegmentService.update(
      auth.projectId,
      segmentId,
      SegmentSchemas.update.parse(req.body ?? {}),
    );

    return res.status(200).json(segment);
  }

  /**
   * DELETE /segments/:id
   * Delete a segment
   */
  @Delete(':id')
  @Middleware([requireAuth, requirePermission('segments', 'write'), requireEmailVerified])
  @CatchAsync
  public async delete(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = req.params.id as string;

    if (!segmentId) {
      throw new HttpException(400, 'Segment ID is required');
    }

    await SegmentService.delete(auth.projectId, segmentId);

    return res.status(204).send();
  }

  /**
   * POST /segments/:id/members
   * Add contacts to a static segment by email
   */
  @Post(':id/members')
  @Middleware([requireAuth, requirePermission('segments', 'write'), requireEmailVerified])
  @CatchAsync
  public async addMembers(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = req.params.id as string;
    const {emails, createMissing, subscribed} = SegmentSchemas.addMembers.parse(req.body ?? {});

    if (!segmentId) {
      throw new HttpException(400, 'Segment ID is required');
    }

    const result = await SegmentService.addContacts(auth.projectId, segmentId, emails, createMissing, subscribed);

    return res.status(200).json(result);
  }

  /**
   * DELETE /segments/:id/members
   * Remove contacts from a static segment by email
   */
  @Delete(':id/members')
  @Middleware([requireAuth, requirePermission('segments', 'write'), requireEmailVerified])
  @CatchAsync
  public async removeMembers(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = req.params.id as string;
    const {emails} = SegmentSchemas.removeMembers.parse(req.body ?? {});

    if (!segmentId) {
      throw new HttpException(400, 'Segment ID is required');
    }

    const result = await SegmentService.removeContacts(auth.projectId, segmentId, emails);

    return res.status(200).json(result);
  }

  /**
   * POST /segments/:id/compute
   * Recompute segment membership for all contacts
   */
  @Post(':id/compute')
  @Middleware([requireAuth, requirePermission('segments', 'write'), requireEmailVerified])
  @CatchAsync
  public async compute(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = req.params.id as string;

    if (!segmentId) {
      throw new HttpException(400, 'Segment ID is required');
    }

    const result = await SegmentService.computeMembership(auth.projectId, segmentId);

    return res.status(200).json(result);
  }

  /**
   * POST /segments/:id/refresh
   * Refresh segment member count
   */
  @Post(':id/refresh')
  @Middleware([requireAuth, requirePermission('segments', 'write'), requireEmailVerified])
  @CatchAsync
  public async refresh(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = req.params.id as string;

    if (!segmentId) {
      throw new HttpException(400, 'Segment ID is required');
    }

    const memberCount = await SegmentService.refreshMemberCount(auth.projectId, segmentId);

    return res.status(200).json({memberCount});
  }
}
