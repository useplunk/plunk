import {createHmac} from 'node:crypto';

import {AppConnectedEmail, sendPlatformEmail} from '@plunk/email';
import type {McpConnectionInput} from '@plunk/shared';
import type {ConnectedApp} from '@plunk/types';
import jsonwebtoken from 'jsonwebtoken';
import * as React from 'react';
import signale from 'signale';

import {DASHBOARD_URI, JWT_SECRET, LANDING_URI} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {redis} from '../database/redis.js';
import {HttpException, NotFound} from '../exceptions/index.js';
import type {McpConnectionAccess} from '../middleware/authContext.js';
import {oauthRecordId} from '../mcp/oauthAdapter.js';
import {countAttempt} from '../utils/attempts.js';

import {Keys} from './keys.js';

/** Starts the credential the MCP server calls the API with, to tell it from a secret key. */
export const CONNECTION_TOKEN_PREFIX = 'plunk_mcp_';

// Its own key, so that a session cookie can never pass for a credential or the other way around
const CREDENTIAL_KEY = createHmac('sha256', JWT_SECRET).update('mcp-connection-credential').digest();
/** Only has to outlive one tool call. */
const CREDENTIAL_SECONDS = 5 * 60;

const PROJECTS_PER_DAY = 10;

const withProjects = {projects: {select: {projectId: true}}} as const;

type Connection = Awaited<ReturnType<typeof McpConnectionService.findActiveByGrant>> & {};

/** AI apps that users signed in to Plunk from, through the hosted MCP server. */
export class McpConnectionService {
  public static async create(input: {
    userId: string;
    grantId: string;
    clientId: string;
    clientName: string;
    access: McpConnectionInput;
  }) {
    const {access, ...connection} = input;

    return prisma.mcpConnection.create({
      data: {
        ...connection,
        allProjects: access.allProjects,
        readOnly: access.readOnly,
        canCreateProjects: access.canCreateProjects && !access.readOnly,
        projects: access.allProjects ? undefined : {create: access.projectIds.map(projectId => ({projectId}))},
      },
    });
  }

  // Async for its type: TypeScript cannot name the query object Prisma returns
  public static async findActiveByGrant(grantId: string) {
    return prisma.mcpConnection.findFirst({where: {grantId, revokedAt: null}, include: withProjects});
  }

  /** The projects the connection reaches: what the user allowed, as far as they are still a member. */
  public static projects(connection: Connection): Promise<{id: string; name: string}[]> {
    return prisma.project.findMany({
      where: {
        members: {some: {userId: connection.userId}},
        ...(connection.allProjects ? {} : {id: {in: connection.projects.map(p => p.projectId)}}),
      },
      select: {id: true, name: true},
      orderBy: {createdAt: 'asc'},
    });
  }

  public static issueCredential(connection: {id: string}): string {
    const token = jsonwebtoken.sign({}, CREDENTIAL_KEY, {
      algorithm: 'HS256',
      subject: connection.id,
      expiresIn: CREDENTIAL_SECONDS,
    });

    return `${CONNECTION_TOKEN_PREFIX}${token}`;
  }

  /** Read from the database every time, so a revoked connection stops working at once. */
  public static async verifyCredential(
    credential: string,
  ): Promise<{userId: string; connection: McpConnectionAccess} | null> {
    let id: string | undefined;

    try {
      const token = credential.slice(CONNECTION_TOKEN_PREFIX.length);
      id = (jsonwebtoken.verify(token, CREDENTIAL_KEY, {algorithms: ['HS256']}) as jsonwebtoken.JwtPayload).sub;
    } catch {
      return null;
    }

    const connection = id
      ? await prisma.mcpConnection.findFirst({where: {id, revokedAt: null}, include: withProjects})
      : null;

    if (!connection) {
      return null;
    }

    return {
      userId: connection.userId,
      connection: {
        id: connection.id,
        readOnly: connection.readOnly,
        canCreateProjects: connection.canCreateProjects,
        projectIds: connection.allProjects ? null : connection.projects.map(p => p.projectId),
      },
    };
  }

  public static async assertCanCreateProject(userId: string, connection: McpConnectionAccess): Promise<void> {
    if (!connection.canCreateProjects || connection.readOnly) {
      throw new HttpException(403, 'The user did not let this app create projects. They can do it in the dashboard.');
    }

    const {allowed} = await countAttempt(Keys.Mcp.projectsCreated(userId), PROJECTS_PER_DAY, 24 * 60 * 60);

    if (!allowed) {
      throw new HttpException(429, 'Too many projects created through apps today. Create more in the dashboard.');
    }
  }

  public static async allowProject(connectionId: string, projectId: string): Promise<void> {
    await prisma.mcpConnectionProject.create({data: {connectionId, projectId}});
  }

  /** Never throws: failing to note the use must not fail the request. */
  public static async recordUse(connectionId: string): Promise<void> {
    try {
      if (await redis.set(Keys.Mcp.used(connectionId), '1', 'EX', 5 * 60, 'NX')) {
        await prisma.mcpConnection.update({where: {id: connectionId}, data: {lastUsedAt: new Date()}});
      }
    } catch (error) {
      signale.error('[MCP] Failed to record the use of a connection:', error);
    }
  }

  public static async list(userId: string): Promise<ConnectedApp[]> {
    const connections = await prisma.mcpConnection.findMany({
      where: {userId, revokedAt: null},
      include: {projects: {select: {projectId: true, project: {select: {name: true}}}}},
      orderBy: {createdAt: 'desc'},
    });

    return connections.map(({projects, ...connection}) => ({
      id: connection.id,
      name: connection.clientName,
      allProjects: connection.allProjects,
      projectIds: projects.map(p => p.projectId),
      projectNames: projects.map(p => p.project.name),
      readOnly: connection.readOnly,
      canCreateProjects: connection.canCreateProjects,
      createdAt: connection.createdAt,
      lastUsedAt: connection.lastUsedAt,
    }));
  }

  /** Disconnects the app: its tokens are gone, and requests already under way are refused. */
  public static async revoke(userId: string, id: string): Promise<void> {
    const connection = await prisma.mcpConnection.findFirst({where: {id, userId, revokedAt: null}});

    if (!connection) {
      throw new NotFound('Connected app');
    }

    await this.end(connection.grantId);
  }

  /** Also called when an app gives up its own access, or a refresh token turns out to be stolen. */
  public static async end(grantId: string): Promise<void> {
    await prisma.$transaction([
      prisma.mcpConnection.updateMany({where: {grantId, revokedAt: null}, data: {revokedAt: new Date()}}),
      prisma.oauthRecord.deleteMany({where: {OR: [{grantId}, {id: oauthRecordId('Grant', grantId)}]}}),
    ]);
  }

  /** Tells the user an app was connected: one they didn't connect means someone has their session. */
  public static notifyConnected(user: {email: string}, appName: string): void {
    sendPlatformEmail(
      user.email,
      'An app was connected to your Plunk account',
      React.createElement(AppConnectedEmail, {
        appName,
        accountUrl: `${DASHBOARD_URI}/account`,
        landingUrl: LANDING_URI,
      }),
    ).catch(error => signale.error('[MCP] Failed to send the app connected email:', error));
  }
}
