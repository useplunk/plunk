import {EmailSchemas, UtilitySchemas} from '@plunk/shared';
import type {NextFunction, Request, Response} from 'express';

import {requireAuth, requireEmailVerified} from '../middleware/auth.js';
import {sessionUserId} from '../middleware/authContext.js';
import {dashboardOnly, requirePermission} from '../middleware/permissions.js';
import {sendRateLimit} from '../middleware/rateLimit.js';
import {EmailService} from '../services/EmailService.js';
import {Controller, Get, Middleware, Patch, Post} from '../utils/routing.js';

/**
 * The email resource: looking up one email, and changing a scheduled transactional email
 * (`delivery.at` on POST /v1/send) before it goes out.
 */
@Controller('emails')
export class Emails {
  /**
   * POST /emails/first
   * Send the signed-in user the first email from a verified domain of the project. The content and
   * the recipient are fixed, so it can't be used to mail anyone else.
   *
   * Body: { domain: string }
   */
  @Post('first')
  @Middleware([requireAuth, dashboardOnly, requireEmailVerified, sendRateLimit])
  public async sendFirst(req: Request, res: Response, _next: NextFunction) {
    const {domain} = EmailSchemas.first.parse(req.body);

    const email = await EmailService.sendFirst(res.locals.auth.projectId, sessionUserId(res), domain);

    return res.status(201).json({id: email.id, status: email.status});
  }

  /**
   * GET /emails/:id
   * One email of the project: its status, and when it is scheduled for or was sent
   */
  @Get(':id')
  @Middleware([requireAuth, requirePermission('emails', 'read'), requireEmailVerified])
  public async get(req: Request, res: Response, _next: NextFunction) {
    const {id} = UtilitySchemas.id.parse(req.params);

    const email = await EmailService.getEmail(res.locals.auth.projectId, id);

    return res.status(200).json(email);
  }

  /**
   * GET /emails/:id/attachments/:index
   * Download one attachment of an email, for as long as its content is kept (90 days). The
   * `email.received` event has this address for each file.
   */
  @Get(':id/attachments/:index')
  @Middleware([requireAuth, requirePermission('emails', 'read'), requireEmailVerified])
  public async getAttachment(req: Request, res: Response, _next: NextFunction) {
    const {id, index} = EmailSchemas.attachment.parse(req.params);

    const {filename, content, contentType} = await EmailService.getAttachment(res.locals.auth.projectId, id, index);

    // Always a download: the file may come from anyone, and must never open as a page of the API
    res.attachment(filename);
    res.type(/^[\w.+-]+\/[\w.+-]+$/.test(contentType) ? contentType : 'application/octet-stream');
    return res.status(200).send(Buffer.from(content, 'base64'));
  }

  /**
   * PATCH /emails/:id
   * Move a scheduled transactional email to another time. A time that is not in the future
   * sends it now. 409 EMAIL_NOT_SCHEDULED once it is sending, sent or cancelled.
   *
   * Body: { delivery: { at: ISO 8601 date with timezone } }
   */
  @Patch(':id')
  @Middleware([requireAuth, requirePermission('emails', 'write'), requireEmailVerified])
  public async reschedule(req: Request, res: Response, _next: NextFunction) {
    const {id} = UtilitySchemas.id.parse(req.params);
    const {delivery} = EmailSchemas.reschedule.parse(req.body);

    const email = await EmailService.reschedule(res.locals.auth.projectId, id, delivery.at ?? new Date());

    return res.status(200).json(email);
  }

  /**
   * POST /emails/:id/cancel
   * Cancel a scheduled transactional email. It is not sent or billed, and a notification it
   * held under `delivery.throttle` may be sent again straight away. 409 EMAIL_NOT_SCHEDULED
   * once it is sending, sent or cancelled.
   */
  @Post(':id/cancel')
  @Middleware([requireAuth, requirePermission('emails', 'write'), requireEmailVerified])
  public async cancel(req: Request, res: Response, _next: NextFunction) {
    const {id} = UtilitySchemas.id.parse(req.params);

    const email = await EmailService.cancelScheduled(res.locals.auth.projectId, id);

    return res.status(200).json(email);
  }
}
