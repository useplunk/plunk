import {API_KEY_TEMPLATES} from '@plunk/shared';
import type {NextFunction, Request, Response} from 'express';

import {PLUNK_ENABLED} from '../app/constants.js';
import {isAllowedOrigin} from '../app/origins.js';
import {ErrorCode, HttpException, NotAllowed, NotAuthenticated, ProjectDisabled} from '../exceptions/index.js';
import {ApiKeyService} from '../services/ApiKeyService.js';
import {CONNECTION_TOKEN_PREFIX, McpConnectionService} from '../services/McpConnectionService.js';
import {MembershipService} from '../services/MembershipService.js';
import {ProjectService} from '../services/ProjectService.js';
import {SessionService} from '../services/SessionService.js';
import {UserService} from '../services/UserService.js';

import type {AuthResponse, McpConnectionAccess} from './authContext.js';

/**
 * Middleware requiring a dashboard session JWT; sets res.locals.auth to that user
 */
export const isAuthenticated = (req: Request, res: Response, next: NextFunction) => {
  res.locals.auth = {type: 'jwt', userId: parseJwt(req)} as AuthResponse;

  next();
};

/** The user and what they allowed, for a token the hosted MCP server sent on their behalf. */
async function authenticateConnection(token: string): Promise<{userId: string; connection: McpConnectionAccess}> {
  const access = await McpConnectionService.verifyCredential(token);

  if (!access) {
    throw new HttpException(401, 'This connection has expired or was revoked.', ErrorCode.INVALID_API_KEY);
  }

  return access;
}

/**
 * For account routes an AI app may use too (listing and creating projects). The route itself has to
 * apply `auth.connection`: there is no project here to check it against.
 */
export const isAuthenticatedOrConnected = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith(`Bearer ${CONNECTION_TOKEN_PREFIX}`)) {
      return isAuthenticated(req, res, next);
    }

    const {userId, connection} = await authenticateConnection(bearerToken(authHeader));
    res.locals.auth = {type: 'oauth', userId, connection} as AuthResponse;

    next();
  } catch (error) {
    next(error);
  }
};

const READ_ONLY_PERMISSIONS = API_KEY_TEMPLATES.find(template => template.id === 'read')!.permissions;

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Reject state-changing requests sent by a browser from an origin outside the CORS allow-list.
 *
 * CORS only hides the response from other origins; the request itself still runs. Because the session
 * cookie is attached to cross-site form submissions, any route trusting the cookie alone is open to CSRF
 * without this check. Browsers always send `Origin` on non-GET requests, so a missing header means a
 * non-browser client, which cannot carry a victim's cookie. `Origin: null` is rejected.
 */
export function assertTrustedOrigin(request: Request): void {
  if (SAFE_METHODS.has(request.method)) {
    return;
  }

  const origin = request.headers.origin;

  if (origin !== undefined && !isAllowedOrigin(origin)) {
    throw new NotAllowed('Cross-origin requests are not allowed for this route');
  }
}

/**
 * The signed-in user's id, from the session cookie; 401 without a valid session
 */
export function parseJwt(request: Request): string {
  assertTrustedOrigin(request);

  const id = SessionService.userId(request);

  if (!id) {
    throw new NotAuthenticated();
  }

  return id;
}

/**
 * The token from `Authorization: Bearer <token>`, or a 401 when the header is malformed.
 */
function bearerToken(authHeader: string): string {
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    throw new HttpException(
      401,
      'Authorization header must use Bearer token format: "Authorization: Bearer YOUR_API_KEY"',
      ErrorCode.MISSING_AUTH,
    );
  }

  const apiKey = parts[1];

  if (!apiKey) {
    throw new HttpException(401, 'API key is required in Authorization header', ErrorCode.MISSING_AUTH);
  }

  return apiKey;
}

function rejectWritesToDisabledProject(req: Request, disabled: boolean | undefined) {
  if (!disabled) {
    return;
  }

  const method = req.method.toUpperCase();
  const isWriteOperation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);

  if (isWriteOperation) {
    throw new ProjectDisabled();
  }
}

/**
 * Middleware to require public API key authentication (for /v1/track endpoint only)
 * Validates that the request has a valid public key and sets the project
 */
export const requirePublicKey = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      throw new HttpException(401, 'Authorization header is required', ErrorCode.MISSING_AUTH);
    }

    const apiKey = bearerToken(authHeader);

    // Public-key routes are called from browser code. Rejecting secret keys by name makes a key
    // pasted into a website fail on the first request instead of working while it sits exposed,
    // where anyone could lift it and send email from the project.
    if (apiKey.startsWith('sk_')) {
      throw new HttpException(
        401,
        'Secret keys (sk_*) cannot be used on this endpoint: it is meant for browser code, where a secret key would be exposed. Use your public key (pk_*) instead, and rotate the secret key if it was ever shipped to a browser.',
        ErrorCode.INVALID_API_KEY,
      );
    }

    // Look up project by public key only
    const project = await ProjectService.public(apiKey);

    if (!project) {
      throw new HttpException(
        401,
        'Invalid public API key. Ensure you are using a public key (pk_*) for this endpoint.',
        ErrorCode.INVALID_API_KEY,
      );
    }

    // Set auth response with project ID (before disabled check so it's available for logging)
    res.locals.auth = {
      type: 'apiKey',
      projectId: project.id,
    };

    rejectWritesToDisabledProject(req, project.disabled);

    next();
  } catch (error) {
    next(error);
  }
};

/** The project named in X-Project-Id, provided the user is a member of it. */
async function memberProject(req: Request, userId: string): Promise<{projectId: string; disabled?: boolean}> {
  const projectId = req.headers['x-project-id'] as string | undefined;

  if (!projectId) {
    throw new HttpException(400, 'Project ID is required in X-Project-Id header', ErrorCode.BAD_REQUEST);
  }

  const [membership, project] = await Promise.all([
    MembershipService.getMembership(userId, projectId),
    ProjectService.id(projectId),
  ]);

  if (!membership) {
    throw new HttpException(403, 'You do not have access to this project', ErrorCode.PROJECT_ACCESS_DENIED);
  }

  return {projectId, disabled: project?.disabled};
}

/**
 * Authenticates a bearer token and sets res.locals.auth, including what it may do: a secret key, or
 * the credential the hosted MCP server uses for a signed-in user.
 */
async function authenticateBearer(req: Request, res: Response, authHeader: string): Promise<void> {
  const token = bearerToken(authHeader);

  if (token.startsWith(CONNECTION_TOKEN_PREFIX)) {
    const {userId, connection} = await authenticateConnection(token);
    const {projectId, disabled} = await memberProject(req, userId);

    if (connection.projectIds && !connection.projectIds.includes(projectId)) {
      throw new HttpException(
        403,
        'The user did not give this app access to that project. They can reconnect to change that.',
        ErrorCode.PROJECT_ACCESS_DENIED,
      );
    }

    res.locals.auth = {
      type: 'oauth',
      userId,
      projectId,
      connection,
      permissions: connection.readOnly
        ? {fullAccess: false, permissions: READ_ONLY_PERMISSIONS}
        : {fullAccess: true, permissions: {}},
    };

    return rejectWritesToDisabledProject(req, disabled);
  }

  const key = await ApiKeyService.authenticate(token);

  // Set before the disabled check so the request is logged against the project and key
  res.locals.auth = {
    type: 'apiKey',
    projectId: key.projectId,
    apiKeyId: key.apiKeyId,
    permissions: {fullAccess: key.fullAccess, permissions: key.permissions},
    domainRestriction: key.domainIds ? {domainIds: key.domainIds} : null,
  };

  rejectWritesToDisabledProject(req, key.projectDisabled);
}

/**
 * Middleware to require secret API key authentication
 * Validates that the request has a valid secret key and sets the project
 */
export const requireSecretKey = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      throw new HttpException(401, 'Authorization header is required', ErrorCode.MISSING_AUTH);
    }

    await authenticateBearer(req, res, authHeader);

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Middleware to require authentication - supports both JWT and secret API key
 * For JWT: requires X-Project-Id header and validates user has access to the project
 * For API key: only accepts secret keys (sk_*), derives project from the key
 * For an AI app connection: as JWT, limited to what the user allowed the app
 */
export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;

    // If Authorization header is provided, use it rather than the session
    if (authHeader) {
      await authenticateBearer(req, res, authHeader);
      return next();
    }

    // Otherwise, use JWT authentication
    const userId = parseJwt(req);

    const {projectId, disabled} = await memberProject(req, userId);

    // Set auth response with project ID (before disabled check so it's available for logging)
    res.locals.auth = {
      type: 'jwt',
      userId,
      projectId,
    };

    rejectWritesToDisabledProject(req, disabled);

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Middleware to require email verification
 * Must be used AFTER isAuthenticated or requireProjectAccess
 */
export const requireEmailVerified = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = res.locals.auth;

    if (auth.type === 'apiKey') {
      return next();
    }

    if (!auth.userId) {
      throw new NotAuthenticated();
    }

    const user = await UserService.id(auth.userId);

    if (!user) {
      throw new NotAuthenticated();
    }

    // If platform email verification is disabled, skip check
    if (!PLUNK_ENABLED) {
      return next();
    }

    // OAuth users are always considered verified
    if (user.type !== 'PASSWORD') {
      return next();
    }

    // PASSWORD users must verify email
    if (!user.emailVerified) {
      throw new HttpException(
        403,
        'Please verify your email address to access this resource',
        ErrorCode.EMAIL_VERIFICATION_REQUIRED,
      );
    }

    next();
  } catch (error) {
    next(error);
  }
};
