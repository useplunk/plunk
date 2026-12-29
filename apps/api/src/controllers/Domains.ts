import {buildDnsRecordGroups, DomainSchemas, UtilitySchemas} from '@plunk/shared';
import type {NextFunction, Request, Response} from 'express';

import {AWS_SES_REGION, MAIL_FROM_SUBDOMAIN} from '../app/constants.js';
import {HttpException, NotAllowed, NotFound} from '../exceptions/index.js';
import {requireAuth, requireEmailVerified} from '../middleware/auth.js';
import {sessionUserId} from '../middleware/authContext.js';
import {requirePermission} from '../middleware/permissions.js';
import {DomainDnsService} from '../services/DomainDnsService.js';
import {DomainService} from '../services/DomainService.js';
import {MembershipService} from '../services/MembershipService.js';
import {CatchAsync} from '../utils/asyncHandler.js';
import {Controller, Delete, Get, Middleware, Post} from '../utils/routing.js';

@Controller('domains')
export class Domains {
  /**
   * Get all domains for a project
   */
  @Get('project/:projectId')
  @Middleware([requireAuth, requirePermission('domains', 'read'), requireEmailVerified])
  @CatchAsync
  public async getProjectDomains(_req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;

    const domains = await DomainService.getProjectDomains(auth.projectId);

    return res.status(200).json(domains);
  }

  /**
   * DKIM, MAIL FROM and DMARC status of every domain in a project
   */
  @Get('project/:projectId/authentication')
  @Middleware([requireAuth, requirePermission('domains', 'read'), requireEmailVerified])
  @CatchAsync
  public async getProjectAuthentication(_req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;

    const authentication = await DomainService.getAuthentication(auth.projectId);

    return res.status(200).json(authentication);
  }

  /**
   * Add a new domain to a project
   */
  @Post('')
  @Middleware([requireAuth, requirePermission('domains', 'write'), requireEmailVerified])
  @CatchAsync
  public async addDomain(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {domain} = DomainSchemas.create.parse(req.body);
    const {projectId} = auth;

    // Users need the admin role, in an AI app too (API keys bypass — project-scoped by design)
    if (auth.type !== 'apiKey') {
      await MembershipService.requireAdminAccess(sessionUserId(res), projectId);
    }

    // Block subdomains whose root domain belongs to a disabled project
    const rootCheck = await DomainService.checkSubdomainOfDisabledRoot(domain);
    if (rootCheck.blocked) {
      throw new NotAllowed(
        'This domain cannot be added at this time. Please contact support for assistance.',
      );
    }

    // Check if domain is already linked to another project
    const ownershipCheck = await DomainService.checkDomainOwnership(domain, auth.userId);

    if (ownershipCheck.exists) {
      if (ownershipCheck.projectId === projectId) {
        throw new HttpException(400, 'This domain is already linked to this project.');
      }

      // If domain exists and user is a member of that project, allow it
      if (ownershipCheck.isMember) {
        throw new HttpException(
          400,
          `This domain is already linked to project "${ownershipCheck.projectName}". You are a member of that project, so you can use the domain from there.`,
        );
      }

      // Domain exists but user is not a member - deny access
      throw new HttpException(
        403,
        'This domain is already linked to another project. Only members of that project can use this domain.',
      );
    }

    try {
      const newDomain = await DomainService.addDomain(projectId, domain);

      const dnsRecords = buildDnsRecordGroups({
        dkimTokens: (newDomain.dkimTokens ?? []) as string[],
        mailFromSubdomain: MAIL_FROM_SUBDOMAIN,
        sesRegion: AWS_SES_REGION,
      })
        // Inbound is optional, and its MX on the domain itself would compete with the user's mail provider
        .filter(group => group.key !== 'inbound')
        .flatMap(group => group.records.map(({key: _key, ...record}) => record));

      return res.status(201).json({...newDomain, dnsRecords});
    } catch (error) {
      if (error instanceof Error) {
        throw new HttpException(400, error.message);
      }
      throw error;
    }
  }

  /**
   * Check verification status for a domain
   */
  @Get(':id/verify')
  @Middleware([requireAuth, requirePermission('domains', 'read'), requireEmailVerified])
  @CatchAsync
  public async checkVerification(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);

    const domain = await DomainService.id(id);

    if (!domain || domain.projectId !== auth.projectId) {
      throw new NotFound('domain');
    }

    const verificationStatus = await DomainService.checkVerification(id);

    return res.status(200).json(verificationStatus);
  }

  /**
   * Where a domain's DNS is managed, and which of its records are there
   */
  @Get(':id/dns')
  @Middleware([requireAuth, requirePermission('domains', 'read'), requireEmailVerified])
  @CatchAsync
  public async getDns(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);

    const domain = await DomainService.id(id);

    if (!domain || domain.projectId !== auth.projectId) {
      throw new NotFound('domain');
    }

    return res.status(200).json(await DomainDnsService.check(domain));
  }

  /**
   * Remove a domain from a project
   */
  @Delete(':id')
  @Middleware([requireAuth, requirePermission('domains', 'write'), requireEmailVerified])
  @CatchAsync
  public async removeDomain(req: Request, res: Response, _next: NextFunction) {
    const auth = res.locals.auth;
    const {id} = UtilitySchemas.id.parse(req.params);

    const domain = await DomainService.id(id);

    if (!domain || domain.projectId !== auth.projectId) {
      throw new NotFound('domain');
    }

    // Users need the admin role, in an AI app too (API keys bypass — project-scoped by design)
    if (auth.type !== 'apiKey') {
      await MembershipService.requireAdminAccess(sessionUserId(res), domain.projectId);
    }

    await DomainService.removeDomain(id);

    return res.status(200).json({success: true});
  }
}
