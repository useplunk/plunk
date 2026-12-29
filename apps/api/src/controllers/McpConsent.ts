import {McpSchemas} from '@plunk/shared';
import type {ConnectionRequest} from '@plunk/types';
import type {NextFunction, Request, Response} from 'express';
import {errors} from 'oidc-provider';

import {DASHBOARD_URI, MCP_ENABLED} from '../app/constants.js';
import {BadRequest, HttpException, NotFound} from '../exceptions/index.js';
import {isLocalRedirect, MCP_RESOURCE, MCP_SCOPE} from '../mcp/oauthProvider.js';
import {oauthProvider} from '../mcp/index.js';
import {isAuthenticated, requireEmailVerified} from '../middleware/auth.js';
import {sessionUserId} from '../middleware/authContext.js';
import {McpConnectionService} from '../services/McpConnectionService.js';
import {MfaService} from '../services/MfaService.js';
import {UserService} from '../services/UserService.js';
import {CatchAsync} from '../utils/asyncHandler.js';
import {Controller, Get, Middleware, Post} from '../utils/routing.js';

const NAME_MAX_LENGTH = 60;

/**
 * The request the app sent the user here with. The library finds it by a cookie it set in this
 * browser, so someone else's request can't be approved by sending its link to a Plunk user.
 */
async function pendingRequest(req: Request, res: Response) {
  if (!MCP_ENABLED) {
    throw new NotFound('Connection request');
  }

  const interaction = await oauthProvider()
    .interactionDetails(req, res)
    .catch((error: unknown) => {
      if (error instanceof errors.SessionNotFound) return null;
      throw error;
    });

  const client = interaction && (await oauthProvider().Client.find(String(interaction.params.client_id)));

  if (!interaction || interaction.uid !== req.params.uid || !client) {
    throw new HttpException(404, 'This request has expired. Go back to your app and connect again.');
  }

  // Set only for apps identified by a document on their own site: nobody else can claim that address
  const verifiedHost = /^https:/.test(client.clientId) ? new URL(client.clientId).hostname : null;
  const redirectUri = String(interaction.params.redirect_uri);

  return {
    interaction,
    client,
    verifiedHost,
    redirectUri,
    name: appName(client.clientName) ?? verifiedHost ?? 'An app',
  };
}

/** The name the app gave itself, without characters that could rearrange the text around it. */
function appName(name: string | undefined): string | undefined {
  return (
    name
      ?.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '')
      .trim()
      .slice(0, NAME_MAX_LENGTH) || undefined
  );
}

/** What the dashboard's consent page (/connect/:uid) calls while a user connects an AI app. */
@Controller('mcp/oauth/interaction')
export class McpConsent {
  /** Where the OAuth server sends the browser. */
  @Get(':uid')
  @CatchAsync
  public async open(req: Request, res: Response, _next: NextFunction) {
    return res.redirect(`${DASHBOARD_URI}/connect/${encodeURIComponent(String(req.params.uid))}`);
  }

  @Get(':uid/details')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async details(req: Request, res: Response<ConnectionRequest>, _next: NextFunction) {
    const {name, verifiedHost, redirectUri} = await pendingRequest(req, res);
    const isLocal = isLocalRedirect(redirectUri);

    return res.status(200).json({
      name,
      verifiedHost,
      redirectHost: isLocal ? null : new URL(redirectUri).hostname,
    });
  }

  @Post(':uid/approve')
  @Middleware([isAuthenticated, requireEmailVerified])
  @CatchAsync
  public async approve(req: Request, res: Response, _next: NextFunction) {
    const userId = sessionUserId(res);
    const access = McpSchemas.connect.parse(req.body);
    const {interaction, client, name} = await pendingRequest(req, res);

    const projects = await UserService.projects(userId);
    if (access.projectIds.some(id => !projects.some(project => project.id === id))) {
      throw new BadRequest('You are not a member of one of these projects');
    }

    // It hands out access, like creating an API key
    await MfaService.requireRecentStepUp(req, userId);

    const user = await UserService.id(userId);
    if (!user) {
      throw new NotFound('User');
    }

    const provider = oauthProvider();
    const grant = new provider.Grant({accountId: userId, clientId: client.clientId});
    grant.addOIDCScope('offline_access');
    grant.addResourceScope(MCP_RESOURCE, MCP_SCOPE);
    const grantId = await grant.save();

    await McpConnectionService.create({userId, grantId, clientId: client.clientId, clientName: name, access});
    McpConnectionService.notifyConnected(user, name);

    const redirectTo = await provider.interactionResult(req, res, {
      ...interaction.result,
      login: {accountId: userId},
      consent: {grantId},
    });

    return res.status(200).json({redirectTo});
  }

  @Post(':uid/deny')
  @Middleware([isAuthenticated])
  @CatchAsync
  public async deny(req: Request, res: Response, _next: NextFunction) {
    await pendingRequest(req, res);

    const redirectTo = await oauthProvider().interactionResult(req, res, {
      error: 'access_denied',
      error_description: 'The user did not approve the connection',
    });

    return res.status(200).json({redirectTo});
  }
}
