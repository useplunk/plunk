import {TemplateType} from '@plunk/db';
import {TemplateSchemas} from '@plunk/shared';
import type {NextFunction, Request, Response} from 'express';
import {HttpException} from '../exceptions/index.js';
import {requireAuth, requireEmailVerified} from '../middleware/auth.js';
import {requirePermission} from '../middleware/permissions.js';
import {DomainService} from '../services/DomainService.js';
import {TemplateService} from '../services/TemplateService.js';
import {parseListSort} from '../utils/listSort.js';
import {assertValidTemplateSyntax} from '../utils/templateValidation.js';
import {CatchAsync} from '../utils/asyncHandler.js';
import {parseIntParam} from '../utils/intParam.js';
import {Controller, Delete, Get, Middleware, Patch, Post} from '../utils/routing.js';

@Controller('templates')
export class Templates {
  /**
   * GET /templates
   * List all templates for the authenticated project
   *
   * Query params:
   * - page, pageSize: pagination
   * - search: filter by name/description/subject
   * - type: filter by TemplateType
   * - sort: name | createdAt | updatedAt (default: createdAt)
   * - dir: asc | desc (default: desc)
   */
  @Get('')
  @Middleware([requireAuth, requirePermission('templates', 'read'), requireEmailVerified])
  @CatchAsync
  public async list(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const page = parseIntParam(req.query.page, {default: 1});
    const pageSize = parseIntParam(req.query.pageSize, {default: 20, max: 100});
    const search = req.query.search as string | undefined;
    const type = req.query.type as TemplateType | undefined;
    const sort = parseListSort(req.query.sort, req.query.dir, {field: 'createdAt', direction: 'desc'});

    const result = await TemplateService.list(auth.projectId, page, pageSize, search, type, sort);

    return res.status(200).json(result);
  }

  /**
   * GET /templates/:id
   * Get a specific template by ID
   */
  @Get(':id')
  @Middleware([requireAuth, requirePermission('templates', 'read'), requireEmailVerified])
  @CatchAsync
  public async get(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const templateId = req.params.id as string;

    if (!templateId) {
      throw new HttpException(400, 'Template ID is required');
    }

    const template = await TemplateService.get(auth.projectId, templateId);

    return res.status(200).json(template);
  }

  /**
   * POST /templates
   * Create a new template
   */
  @Post('')
  @Middleware([requireAuth, requirePermission('templates', 'write'), requireEmailVerified])
  @CatchAsync
  public async create(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const data = TemplateSchemas.create.parse(req.body ?? {});

    assertValidTemplateSyntax({subject: data.subject, body: data.body});

    await DomainService.verifyEmailDomain(data.from, auth.projectId, auth.domainRestriction);

    const template = await TemplateService.create(auth.projectId, data);

    return res.status(201).json(template);
  }

  /**
   * PATCH /templates/:id
   * Update a template
   */
  @Patch(':id')
  @Middleware([requireAuth, requirePermission('templates', 'write'), requireEmailVerified])
  @CatchAsync
  public async update(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const templateId = req.params.id as string;
    const data = TemplateSchemas.update.parse(req.body ?? {});

    if (!templateId) {
      throw new HttpException(400, 'Template ID is required');
    }

    assertValidTemplateSyntax({subject: data.subject, body: data.body});

    if (data.from) {
      await DomainService.verifyEmailDomain(data.from, auth.projectId, auth.domainRestriction);
    }

    const template = await TemplateService.update(auth.projectId, templateId, data);

    return res.status(200).json(template);
  }

  /**
   * DELETE /templates/:id
   * Delete a template
   */
  @Delete(':id')
  @Middleware([requireAuth, requirePermission('templates', 'write'), requireEmailVerified])
  @CatchAsync
  public async delete(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const templateId = req.params.id as string;

    if (!templateId) {
      throw new HttpException(400, 'Template ID is required');
    }

    await TemplateService.delete(auth.projectId, templateId);

    return res.status(204).send();
  }

  /**
   * POST /templates/bulk-update
   * Apply a bulk operation to multiple templates at once.
   *
   * Currently supports `{ids: string[], delete: true}` for bulk delete.
   * The schema is intentionally open-ended so tag-related fields
   * (addTags / removeTags) can stack on the same endpoint once a
   * `Template.tags` column exists.
   *
   * Atomicity: the underlying service wraps the ownership check, the
   * workflow-step-reference check, and the delete in a single Prisma
   * transaction, so a partial bulk delete is not possible.
   */
  @Post('bulk-update')
  @Middleware([requireAuth, requirePermission('templates', 'write'), requireEmailVerified])
  @CatchAsync
  public async bulkUpdate(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;

    // Let Zod throw on invalid input so the global error handler in app.ts
    // formats it into the standard {success:false, error:{message, ...}}
    // envelope, matching every other endpoint in this controller.
    const data = TemplateSchemas.bulkUpdate.parse(req.body);

    const result = await TemplateService.bulkUpdate(auth.projectId, data);

    return res.status(200).json(result);
  }

  /**
   * POST /templates/:id/duplicate
   * Duplicate a template
   */
  @Post(':id/duplicate')
  @Middleware([requireAuth, requirePermission('templates', 'write'), requireEmailVerified])
  @CatchAsync
  public async duplicate(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const templateId = req.params.id as string;

    if (!templateId) {
      throw new HttpException(400, 'Template ID is required');
    }

    const template = await TemplateService.duplicate(auth.projectId, templateId, auth.domainRestriction);

    return res.status(201).json(template);
  }

  /**
   * GET /templates/:id/usage
   * Get template usage statistics
   */
  @Get(':id/usage')
  @Middleware([requireAuth, requirePermission('templates', 'read'), requireEmailVerified])
  @CatchAsync
  public async getUsage(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const templateId = req.params.id as string;

    if (!templateId) {
      throw new HttpException(400, 'Template ID is required');
    }

    const usage = await TemplateService.getUsage(auth.projectId, templateId);

    return res.status(200).json(usage);
  }
}
