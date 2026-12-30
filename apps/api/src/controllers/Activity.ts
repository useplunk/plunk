import type {NextFunction, Request, Response} from 'express';
import {ActivityType} from '@plunk/types';
import {type FieldError, ValidationError} from '../exceptions/index.js';
import {requireAuth, requireEmailVerified} from '../middleware/auth.js';
import {requirePermission} from '../middleware/permissions.js';
import {ActivityService} from '../services/ActivityService.js';
import {parseDateParam, parseDateRangeParams} from '../utils/dateParam.js';
import {parseIntParam} from '../utils/intParam.js';
import {routeParam} from '../utils/routeParam.js';
import {Controller, Get, Middleware} from '../utils/routing.js';

@Controller('activity')
export class Activity {
  /**
   * GET /activity
   * Get unified activity feed for the project
   *
   * Query params:
   * - limit: number (default 50, max 100)
   * - cursor: string (pagination cursor: timestamp_id)
   * - types: ActivityType[] (filter by activity types)
   * - contactId: string (filter by contact)
   * - startDate: ISO date string (bounds every page; without it, only the first page
   *   defaults to the last 30 days, or no floor when contactId is set)
   * - endDate: ISO date string
   */
  @Get('')
  @Middleware([requireAuth, requirePermission('emails', 'read'), requireEmailVerified])
  public async getActivities(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const limit = parseIntParam(req.query.limit, {default: 50, max: 100});
    const cursor = req.query.cursor as string | undefined;
    const contactId = req.query.contactId as string | undefined;

    const errors: FieldError[] = [];
    const startDate = parseDateParam(req.query.startDate, 'startDate', errors);
    const endDate = parseDateParam(req.query.endDate, 'endDate', errors);
    if (cursor) {
      const [rawTimestamp] = cursor.split('_');
      const timestamp = rawTimestamp && /^-?\d+$/.test(rawTimestamp) ? Number(rawTimestamp) : Number.NaN;
      if (!Number.isFinite(timestamp) || Number.isNaN(new Date(timestamp).getTime())) {
        errors.push({
          field: 'cursor',
          message: 'cursor must be a valid pagination cursor',
          code: 'invalid_cursor',
          received: cursor,
        });
      }
    }
    if (errors.length > 0) {
      throw new ValidationError(errors);
    }

    // Parse types filter (comma-separated)
    let types: ActivityType[] | undefined;
    if (req.query.types) {
      const typesParam = req.query.types as string;
      types = typesParam
        .split(',')
        .filter(t => Object.values(ActivityType).includes(t as ActivityType)) as ActivityType[];
    }

    const result = await ActivityService.getActivities(
      auth.projectId,
      limit,
      cursor,
      types,
      contactId,
      startDate,
      endDate,
    );

    return res.status(200).json(result);
  }

  /**
   * GET /activity/stats
   * Get activity statistics for the project
   *
   * Query params:
   * - startDate: ISO date string (defaults to 30 days ago)
   * - endDate: ISO date string (defaults to now)
   * - emailsOnly: "true" to leave out totalEvents and totalWorkflowsStarted, which is much faster
   */
  @Get('stats')
  @Middleware([requireAuth, requirePermission('emails', 'read'), requireEmailVerified])
  public async getStats(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {startDate, endDate} = parseDateRangeParams(req.query);

    const stats =
      req.query.emailsOnly === 'true'
        ? await ActivityService.getEmailStats(auth.projectId, startDate, endDate)
        : await ActivityService.getStats(auth.projectId, startDate, endDate);

    return res.status(200).json(stats);
  }

  /**
   * GET /activity/recent-count
   * Get count of recent activities (for real-time updates)
   *
   * Query params:
   * - minutes: number (default 5)
   */
  @Get('recent-count')
  @Middleware([requireAuth, requirePermission('emails', 'read'), requireEmailVerified])
  public async getRecentCount(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const minutes = parseIntParam(req.query.minutes, {default: 5, max: 60}); // Max 60 minutes

    const count = await ActivityService.getRecentActivityCount(auth.projectId, minutes);

    return res.status(200).json({count, minutes});
  }

  /**
   * GET /activity/types
   * Get available activity types (for UI filters)
   */
  @Get('types')
  @Middleware([requireAuth, requirePermission('emails', 'read'), requireEmailVerified])
  public async getTypes(_req: Request, res: Response, _next: NextFunction) {
    const types = Object.values(ActivityType);
    return res.status(200).json({types});
  }

  /**
   * GET /activity/emails/:id
   * Get the body of an email in the feed, for its preview
   */
  @Get('emails/:id')
  @Middleware([requireAuth, requirePermission('emails', 'read'), requireEmailVerified])
  public async getEmailBody(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const email = await ActivityService.getEmailBody(auth.projectId, routeParam(req, 'id'));

    return res.status(200).json(email);
  }

  /**
   * GET /activity/upcoming
   * Get upcoming scheduled activities (campaigns and workflow emails)
   *
   * Query params:
   * - limit: number (default 50, max 100)
   * - daysAhead: number (default 30, max 90)
   */
  @Get('upcoming')
  @Middleware([requireAuth, requirePermission('emails', 'read'), requireEmailVerified])
  public async getUpcoming(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const limit = parseIntParam(req.query.limit, {default: 50, max: 100});
    const daysAhead = parseIntParam(req.query.daysAhead, {default: 30, max: 90});

    const activities = await ActivityService.getUpcomingActivities(auth.projectId, limit, daysAhead);

    return res.status(200).json({activities});
  }
}
