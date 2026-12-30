import {SegmentSchemas} from '@plunk/shared';
import type {NextFunction, Request, Response} from 'express';
import {requireAuth, requireEmailVerified} from '../middleware/auth.js';
import {requirePermission} from '../middleware/permissions.js';
import {SegmentService} from '../services/SegmentService.js';
import {parseIntParam} from '../utils/intParam.js';
import {routeParam} from '../utils/routeParam.js';
import {Controller, Delete, Get, Middleware, Patch, Post} from '../utils/routing.js';

@Controller('segments')
export class Segments {
  /**
   * GET /segments
   * List all segments for the authenticated project
   */
  @Get('')
  @Middleware([requireAuth, requirePermission('segments', 'read'), requireEmailVerified])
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
  public async get(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = routeParam(req, 'id');

    const segment = await SegmentService.get(auth.projectId, segmentId);

    return res.status(200).json(segment);
  }

  /**
   * GET /segments/:id/contacts
   * Get contacts that match a segment's filters
   */
  @Get(':id/contacts')
  @Middleware([requireAuth, requirePermission('segments', 'read'), requireEmailVerified])
  public async getContacts(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = routeParam(req, 'id');
    const page = parseIntParam(req.query.page, {default: 1});
    const pageSize = parseIntParam(req.query.pageSize, {default: 20, max: 100});

    const result = await SegmentService.getContacts(auth.projectId, segmentId, page, pageSize);

    return res.status(200).json(result);
  }

  /**
   * POST /segments
   * Create a new segment
   */
  @Post('')
  @Middleware([requireAuth, requirePermission('segments', 'write'), requireEmailVerified])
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
  public async update(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = routeParam(req, 'id');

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
  public async delete(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = routeParam(req, 'id');

    await SegmentService.delete(auth.projectId, segmentId);

    return res.status(204).send();
  }

  /**
   * POST /segments/:id/members
   * Add contacts to a static segment by email
   */
  @Post(':id/members')
  @Middleware([requireAuth, requirePermission('segments', 'write'), requireEmailVerified])
  public async addMembers(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = routeParam(req, 'id');
    const {emails, createMissing, subscribed} = SegmentSchemas.addMembers.parse(req.body ?? {});

    const result = await SegmentService.addContacts(auth.projectId, segmentId, emails, createMissing, subscribed);

    return res.status(200).json(result);
  }

  /**
   * DELETE /segments/:id/members
   * Remove contacts from a static segment by email
   */
  @Delete(':id/members')
  @Middleware([requireAuth, requirePermission('segments', 'write'), requireEmailVerified])
  public async removeMembers(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = routeParam(req, 'id');
    const {emails} = SegmentSchemas.removeMembers.parse(req.body ?? {});

    const result = await SegmentService.removeContacts(auth.projectId, segmentId, emails);

    return res.status(200).json(result);
  }

  /**
   * POST /segments/:id/compute
   * Recompute segment membership for all contacts
   */
  @Post(':id/compute')
  @Middleware([requireAuth, requirePermission('segments', 'write'), requireEmailVerified])
  public async compute(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = routeParam(req, 'id');

    const result = await SegmentService.computeMembership(auth.projectId, segmentId);

    return res.status(200).json(result);
  }

  /**
   * POST /segments/:id/refresh
   * Refresh segment member count
   */
  @Post(':id/refresh')
  @Middleware([requireAuth, requirePermission('segments', 'write'), requireEmailVerified])
  public async refresh(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const segmentId = routeParam(req, 'id');

    const memberCount = await SegmentService.refreshMemberCount(auth.projectId, segmentId);

    return res.status(200).json({memberCount});
  }
}
