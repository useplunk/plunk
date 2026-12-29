import type {NextFunction, Request, Response} from 'express';
import {prisma} from '../database/prisma.js';
import {HttpException, NotFound} from '../exceptions/index.js';
import {requireAuth, requireEmailVerified} from '../middleware/auth.js';
import {requirePermission} from '../middleware/permissions.js';
import {ContactService} from '../services/ContactService.js';
import {EventService} from '../services/EventService.js';
import {CatchAsync} from '../utils/asyncHandler.js';
import {parseIntParam} from '../utils/intParam.js';
import {Controller, Delete, Get, Middleware, Post} from '../utils/routing.js';

@Controller('events')
export class Events {
  /**
   * POST /events/track
   * Track a custom event (can trigger workflows)
   */
  @Post('track')
  @Middleware([requireAuth, requirePermission('events', 'write'), requireEmailVerified])
  @CatchAsync
  public async track(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {name, contactId, emailId, data} = req.body;

    if (!name) {
      throw new HttpException(400, 'Event name is required');
    }

    EventService.assertNotReserved(String(name), 'name');

    // Both IDs are client-supplied: they must belong to the authenticated project
    // before they are recorded or used to start workflows (cross-tenant IDOR)
    if (contactId) {
      // Throws a 404 when the contact belongs to another project
      await ContactService.get(auth.projectId, contactId);
    }

    if (emailId) {
      const email = await prisma.email.findFirst({
        where: {id: emailId, projectId: auth.projectId},
        select: {id: true},
      });

      if (!email) {
        throw new NotFound('email', emailId);
      }
    }

    const event = await EventService.trackEvent(auth.projectId, name, contactId, emailId, data);

    return res.status(201).json(event);
  }

  /**
   * GET /events
   * List events for the project
   */
  @Get('')
  @Middleware([requireAuth, requirePermission('events', 'read'), requireEmailVerified])
  @CatchAsync
  public async list(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const eventName = req.query.eventName as string | undefined;
    const limit = parseIntParam(req.query.limit, {default: 100});

    const events = await EventService.getProjectEvents(auth.projectId, eventName, limit);

    return res.status(200).json({events});
  }

  /**
   * GET /events/stats
   * Get event statistics
   */
  @Get('stats')
  @Middleware([requireAuth, requirePermission('events', 'read'), requireEmailVerified])
  @CatchAsync
  public async stats(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
    const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;

    const stats = await EventService.getEventStats(auth.projectId, startDate, endDate);

    return res.status(200).json(stats);
  }

  /**
   * GET /events/contact/:contactId
   * Get events for a specific contact
   */
  @Get('contact/:contactId')
  @Middleware([requireAuth, requirePermission('events', 'read'), requireEmailVerified])
  @CatchAsync
  public async getContactEvents(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const contactId = req.params.contactId as string;
    const limit = parseIntParam(req.query.limit, {default: 50});

    if (!contactId) {
      throw new HttpException(400, 'Contact ID is required');
    }

    const events = await EventService.getContactEvents(auth.projectId, contactId, limit);

    return res.status(200).json({events});
  }

  /**
   * GET /events/names
   * Get unique event names for the project
   */
  @Get('names')
  @Middleware([requireAuth, requirePermission('events', 'read'), requireEmailVerified])
  @CatchAsync
  public async getEventNames(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;

    const eventNames = await EventService.getUniqueEventNames(auth.projectId);

    return res.status(200).json({eventNames});
  }

  /**
   * GET /events/:eventName/usage
   * Check if an event is used in segments/workflows and get usage statistics
   * Returns information about where the event is used and whether it can be safely deleted
   */
  @Get(':eventName/usage')
  @Middleware([requireAuth, requirePermission('events', 'read'), requireEmailVerified])
  @CatchAsync
  public async getEventUsage(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const eventName = req.params.eventName as string;

    if (!eventName) {
      throw new HttpException(400, 'Event name is required');
    }

    const usage = await EventService.getEventUsage(auth.projectId, eventName);
    return res.status(200).json(usage);
  }

  /**
   * DELETE /events/:eventName
   * Delete all events with a specific name
   * Only works if the event is not used in any segments or workflows
   */
  @Delete(':eventName')
  @Middleware([requireAuth, requirePermission('events', 'write'), requireEmailVerified])
  @CatchAsync
  public async deleteEvent(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const eventName = req.params.eventName as string;

    if (!eventName) {
      throw new HttpException(400, 'Event name is required');
    }

    const result = await EventService.deleteEvent(auth.projectId, eventName);
    return res.status(200).json(result);
  }
}
