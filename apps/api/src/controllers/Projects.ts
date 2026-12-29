import type {ProjectSetupState} from '@plunk/types';
import type {NextFunction, Request, Response} from 'express';
import {ApiKeySchemas, isApiKeyWidening, MembershipSchemas, UtilitySchemas} from '@plunk/shared';
import {generatePublicKey} from '@plunk/shared/api-keys';

import {prisma} from '../database/prisma.js';
import {redis} from '../database/redis.js';
import {HttpException, NotAuthenticated} from '../exceptions/index.js';
import {isAuthenticated, requireAuth, requireEmailVerified} from '../middleware/auth.js';
import {sessionUserId} from '../middleware/authContext.js';
import {dashboardOnly, requirePermission} from '../middleware/permissions.js';
import type {Actor} from '../services/ApiKeyService.js';
import {ApiKeyService} from '../services/ApiKeyService.js';
import {ContactService} from '../services/ContactService.js';
import {DeliverabilityService} from '../services/DeliverabilityService.js';
import {EmailService} from '../services/EmailService.js';
import {Keys} from '../services/keys.js';
import {MembershipService} from '../services/MembershipService.js';
import {MfaService} from '../services/MfaService.js';
import {SecurityNoticeService} from '../services/SecurityNoticeService.js';
import {SecurityService} from '../services/SecurityService.js';
import {UserService} from '../services/UserService.js';
import {CatchAsync} from '../utils/asyncHandler.js';
import {Controller, Delete, Get, Middleware, Patch, Post} from '../utils/routing.js';

async function actor(userId: string): Promise<Actor> {
  const user = await UserService.id(userId);
  if (!user) {
    throw new NotAuthenticated();
  }
  return {id: user.id, email: user.email};
}

/** For the routes a secret key can call too: a key reaches its own project, a member theirs. */
async function requireProjectAccess(res: Response, projectId: string): Promise<void> {
  const {auth} = res.locals;
  if (auth.type === 'jwt') {
    await MembershipService.requireAccess(sessionUserId(res), projectId);
  } else if (auth.projectId !== projectId) {
    throw new HttpException(404, 'Project not found or you do not have access');
  }
}

/** Responses that carry a plaintext key must never be stored by a browser or proxy. */
function noStore(res: Response) {
  res.set('Cache-Control', 'no-store');
}

@Controller('projects')
export class Projects {
  /**
   * Get project setup state for dashboard quick start
   * GET /projects/:id/setup-state
   */
  @Get(':id/setup-state')
  @Middleware([requireAuth, requirePermission('analytics', 'read'), requireEmailVerified])
  @CatchAsync
  private async getSetupState(req: Request, res: Response, _next: NextFunction) {
    const {id} = UtilitySchemas.id.parse(req.params);

    await requireProjectAccess(res, id);

    const members = await MembershipService.getMembers(id);

    const project = await prisma.project.findUnique({
      where: {id},
      select: {
        subscription: true,
        workflows: {take: 1, select: {id: true}},
        campaigns: {take: 1, select: {id: true}},
        _count: {
          select: {
            contacts: {
              where: {email: {notIn: members.map(({email}) => ContactService.normalizeEmail(email))}},
            },
            domains: {
              where: {verified: true},
            },
            workflows: {
              where: {enabled: true},
            },
            templates: true,
          },
        },
      },
    });

    if (!project) {
      throw new HttpException(404, 'Project not found');
    }

    const lastCampaign = await prisma.campaign.findFirst({
      where: {
        projectId: id,
        status: 'SENT',
        sentAt: {not: null},
      },
      orderBy: {
        sentAt: 'desc',
      },
      select: {
        sentAt: true,
      },
    });

    return res.json({
      success: true,
      data: {
        hasSubscription: !!project.subscription,
        hasVerifiedDomain: project._count.domains > 0,
        contactCount: project._count.contacts,
        lastCampaignSentAt: lastCampaign?.sentAt || null,
        hasEnabledWorkflow: project._count.workflows > 0,
        hasTemplate: project._count.templates > 0,
        hasContent: project._count.templates > 0 || project.workflows.length > 0 || project.campaigns.length > 0,
        hasSentEmail: await EmailService.hasSent(id),
        latestEmailStatus: await EmailService.latestStatus(id),
      } satisfies ProjectSetupState,
    });
  }

  /**
   * Get project security metrics
   * GET /projects/:id/security
   */
  @Get(':id/security')
  @Middleware([requireAuth, requirePermission('analytics', 'read'), requireEmailVerified])
  @CatchAsync
  private async getSecurityMetrics(req: Request, res: Response, _next: NextFunction) {
    const {id} = UtilitySchemas.id.parse(req.params);

    await requireProjectAccess(res, id);

    const metrics = await SecurityService.getProjectSecurityMetrics(id);

    return res.json({
      success: true,
      data: metrics,
    });
  }

  /**
   * Why the project's email didn't arrive over the last 30 days, grouped by cause
   * GET /projects/:id/security/deliverability
   */
  @Get(':id/security/deliverability')
  @Middleware([requireAuth, requirePermission('analytics', 'read'), requireEmailVerified])
  @CatchAsync
  private async getDeliverability(req: Request, res: Response, _next: NextFunction) {
    const {id} = UtilitySchemas.id.parse(req.params);

    await requireProjectAccess(res, id);

    return res.json({success: true, data: await DeliverabilityService.getInsights(id)});
  }

  /**
   * Unsubscribe contacts that keep bouncing for a full mailbox or an unreachable domain
   * POST /projects/:id/security/deliverability/unsubscribe-repeat-bounces
   */
  @Post(':id/security/deliverability/unsubscribe-repeat-bounces')
  @Middleware([requireAuth, requirePermission('contacts', 'write'), requireEmailVerified])
  @CatchAsync
  private async unsubscribeRepeatBounces(req: Request, res: Response, _next: NextFunction) {
    const {id} = UtilitySchemas.id.parse(req.params);

    await requireProjectAccess(res, id);

    return res.json({success: true, data: await DeliverabilityService.unsubscribeRepeatSoftBounces(id)});
  }

  /**
   * Get all members of a project
   * GET /projects/:id/members
   */
  @Get(':id/members')
  @Middleware([requireAuth, dashboardOnly, requireEmailVerified])
  @CatchAsync
  private async getMembers(req: Request, res: Response, _next: NextFunction) {
    const {id} = UtilitySchemas.id.parse(req.params);

    await MembershipService.requireAccess(sessionUserId(res), id);

    const members = await MembershipService.getMembers(id);

    return res.json({
      success: true,
      data: members,
    });
  }

  /**
   * Add a member to a project by email
   * POST /projects/:id/members
   * Body: { email: string, role?: 'ADMIN' | 'MEMBER' }
   */
  @Post(':id/members')
  @Middleware([requireAuth, dashboardOnly, requireEmailVerified])
  @CatchAsync
  private async addMember(req: Request, res: Response, _next: NextFunction) {
    const {id} = UtilitySchemas.id.parse(req.params);

    if (!id) {
      throw new HttpException(400, 'Project ID is required');
    }

    const parseResult = MembershipSchemas.addMember.safeParse(req.body);
    if (!parseResult.success) {
      throw new HttpException(400, parseResult.error.issues[0]?.message || 'Invalid request body');
    }

    const {email, role} = parseResult.data;

    await MembershipService.requireAdminAccess(sessionUserId(res), id);
    await MfaService.requireRecentStepUp(req, sessionUserId(res));

    const userToAdd = await UserService.email(email);

    if (!userToAdd) {
      throw new HttpException(404, 'User with this email does not have an account');
    }

    const newMembership = await MembershipService.addMember(id, userToAdd.id, role);

    void SecurityNoticeService.notifyAdmins(id, {
      event: 'member-added',
      actorEmail: (await actor(sessionUserId(res))).email,
      subject: userToAdd.email,
    });

    return res.json({
      success: true,
      data: {
        userId: userToAdd.id,
        email: userToAdd.email,
        role: newMembership.role,
      },
    });
  }

  /**
   * Update a member's role
   * PATCH /projects/:id/members/:userId
   * Body: { role: 'ADMIN' | 'MEMBER' }
   */
  @Patch(':id/members/:userId')
  @Middleware([requireAuth, dashboardOnly, requireEmailVerified])
  @CatchAsync
  private async updateMemberRole(req: Request, res: Response, _next: NextFunction) {
    const {id, userId} = req.params as {id: string; userId: string};

    if (!id) {
      throw new HttpException(400, 'Project ID is required');
    }
    if (!userId) {
      throw new HttpException(400, 'User ID is required');
    }

    const parseResult = MembershipSchemas.updateRole.safeParse(req.body);
    if (!parseResult.success) {
      throw new HttpException(400, parseResult.error.issues[0]?.message || 'Invalid request body');
    }

    const {role} = parseResult.data;

    await MembershipService.requireAdminAccess(sessionUserId(res), id);
    if (role === 'ADMIN') {
      await MfaService.requireRecentStepUp(req, sessionUserId(res));
    }

    const user = await prisma.user.findUnique({
      where: {id: userId},
      select: {id: true, email: true},
    });

    if (!user) {
      throw new HttpException(404, 'User not found');
    }

    // Update role (service handles validation)
    await MembershipService.updateRole(id, userId, role);

    return res.json({
      success: true,
      data: {
        userId: user.id,
        email: user.email,
        role,
      },
    });
  }

  /**
   * Remove a member from a project
   * DELETE /projects/:id/members/:userId
   */
  @Delete(':id/members/:userId')
  @Middleware([requireAuth, dashboardOnly, requireEmailVerified])
  @CatchAsync
  private async removeMember(req: Request, res: Response, _next: NextFunction) {
    const {id, userId} = req.params as {id: string; userId: string};

    if (!id) {
      throw new HttpException(400, 'Project ID is required');
    }
    if (!userId) {
      throw new HttpException(400, 'User ID is required');
    }

    await MembershipService.requireAdminAccess(sessionUserId(res), id);

    // Cannot remove yourself
    if (userId === sessionUserId(res)) {
      throw new HttpException(403, 'You cannot remove yourself from the project');
    }

    // Remove member (service handles validation)
    await MembershipService.removeMember(id, userId);

    return res.json({
      success: true,
      data: {message: 'Member removed successfully'},
    });
  }

  /**
   * Secret API keys of a project: metadata only, never a hash or a key. Any member may read it.
   * GET /projects/:id/api-keys?status=active|revoked
   *
   * Key management uses isAuthenticated (the session cookie), never requireAuth, so no API key can
   * call it. "revoked" lists every key that no longer works: revoked or expired.
   */
  @Get(':id/api-keys')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  private async listApiKeys(req: Request, res: Response, _next: NextFunction) {
    const {id} = UtilitySchemas.id.parse(req.params);
    const {status} = ApiKeySchemas.list.parse(req.query);

    await MembershipService.requireAccess(sessionUserId(res), id);

    return res.json({success: true, data: await ApiKeyService.list(id, status)});
  }

  /**
   * POST /projects/:id/api-keys
   * Returns the key once, in `data.key`.
   */
  @Post(':id/api-keys')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  private async createApiKey(req: Request, res: Response, _next: NextFunction) {
    const userId = sessionUserId(res);
    const {id} = UtilitySchemas.id.parse(req.params);

    await MembershipService.requireAdminAccess(userId, id);
    const input = ApiKeySchemas.create.parse(req.body);
    await MfaService.requireRecentStepUp(req, userId);

    const by = await actor(userId);
    const key = await ApiKeyService.create(id, by, input);

    void SecurityNoticeService.notifyAdmins(id, {event: 'api-key-created', actorEmail: by.email, subject: key.name});

    noStore(res);
    return res.status(201).json({success: true, data: key});
  }

  /**
   * PATCH /projects/:id/api-keys/:keyId
   * Expiry isn't editable: roll the key instead. Edits that widen access need a recent code.
   */
  @Patch(':id/api-keys/:keyId')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  private async updateApiKey(req: Request, res: Response, _next: NextFunction) {
    const userId = sessionUserId(res);
    const {id, keyId} = ApiKeySchemas.keyParams.parse(req.params);

    await MembershipService.requireAdminAccess(userId, id);
    const input = ApiKeySchemas.update.parse(req.body);

    const current = await ApiKeyService.get(id, keyId);
    const currentScope = ApiKeyService.nextScope(current, {});
    if (isApiKeyWidening(currentScope, ApiKeyService.nextScope(current, input))) {
      await MfaService.requireRecentStepUp(req, userId);
    }

    return res.json({success: true, data: await ApiKeyService.update(id, keyId, input)});
  }

  /**
   * POST /projects/:id/api-keys/:keyId/roll
   * Body: { oldKeyExpiresIn: 'now' | '1h' | '24h' | '7d' }. Returns the new key once, in `data.key`.
   */
  @Post(':id/api-keys/:keyId/roll')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  private async rollApiKey(req: Request, res: Response, _next: NextFunction) {
    const userId = sessionUserId(res);
    const {id, keyId} = ApiKeySchemas.keyParams.parse(req.params);

    await MembershipService.requireAdminAccess(userId, id);
    const {oldKeyExpiresIn} = ApiKeySchemas.roll.parse(req.body ?? {});
    await MfaService.requireRecentStepUp(req, userId);

    const by = await actor(userId);
    const {replaced, key} = await ApiKeyService.roll(id, keyId, by, oldKeyExpiresIn);

    void SecurityNoticeService.notifyAdmins(id, {event: 'api-key-rolled', actorEmail: by.email, subject: key.name});

    noStore(res);
    return res.json({success: true, data: {key, replaced}});
  }

  /**
   * POST /projects/:id/api-keys/:keyId/revoke
   * Body: { reason?: string }. Immediate.
   */
  @Post(':id/api-keys/:keyId/revoke')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  private async revokeApiKey(req: Request, res: Response, _next: NextFunction) {
    const userId = sessionUserId(res);
    const {id, keyId} = ApiKeySchemas.keyParams.parse(req.params);

    await MembershipService.requireAdminAccess(userId, id);
    const {reason} = ApiKeySchemas.revoke.parse(req.body ?? {});
    await MfaService.requireRecentStepUp(req, userId);

    const by = await actor(userId);
    const key = await ApiKeyService.revoke(id, keyId, by, reason);

    void SecurityNoticeService.notifyAdmins(id, {event: 'api-key-revoked', actorEmail: by.email, subject: key.name});

    return res.json({success: true, data: key});
  }

  /**
   * Replaces the public key immediately. It only works on /v1/track and is meant to be public, so
   * there is no overlap window and no code prompt.
   * POST /projects/:id/public-key/roll
   */
  @Post(':id/public-key/roll')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  private async rollPublicKey(req: Request, res: Response, _next: NextFunction) {
    const userId = sessionUserId(res);
    const {id} = UtilitySchemas.id.parse(req.params);

    await MembershipService.requireAdminAccess(userId, id);

    const before = await prisma.project.findUnique({where: {id}, select: {public: true}});
    if (!before) {
      throw new HttpException(404, 'Project not found');
    }

    const project = await prisma.project.update({
      where: {id},
      data: {public: generatePublicKey()},
    });

    await redis.del(Keys.Project.public(before.public), Keys.Project.id(id));

    return res.json({success: true, data: project});
  }
}
