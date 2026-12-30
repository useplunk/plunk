import {maxMessageBytes} from '@plunk/shared';
import cookies from 'cookie-parser';
import cors from 'cors';
import type {NextFunction, Request, Response} from 'express';
import {json, raw} from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import signale from 'signale';

import {
  AUTHENTIK_OAUTH_ENABLED,
  GITHUB_OAUTH_ENABLED,
  GOOGLE_OAUTH_ENABLED,
  LANDING_URI,
  MCP_ENABLED,
  MCP_URI,
  NODE_ENV,
  PLUNK_ENABLED,
  PASSKEYS_AVAILABLE,
  PORT,
  RATE_LIMIT_CONTACTS_PER_SECOND,
  RATE_LIMIT_ENABLED,
  RATE_LIMIT_SEND_PER_SECOND,
  RATE_LIMIT_TRACK_PER_SECOND,
  S3_ENABLED,
  SMTP_ENABLED,
  STRIPE_ENABLED,
  TRACKING_TOGGLE_ENABLED,
  TURNSTILE_ENABLED,
  TWO_FACTOR_ENABLED,
} from './app/constants.js';
import {ALLOWED_ORIGINS, isAllowedOrigin} from './app/origins.js';
import {Actions} from './controllers/Actions.js';
import {Activity} from './controllers/Activity.js';
import {Analytics} from './controllers/Analytics.js';
import {Auth} from './controllers/Auth.js';
import {Campaigns} from './controllers/Campaigns.js';
import {Contacts} from './controllers/Contacts.js';
import {Domains} from './controllers/Domains.js';
import {Emails} from './controllers/Emails.js';
import {Events} from './controllers/Events.js';
import {Oauth} from './controllers/Oauth/index.js';
import {Projects} from './controllers/Projects.js';
import {Segments} from './controllers/Segments.js';
import {Templates} from './controllers/Templates.js';
import {Unsubscribe} from './controllers/Unsubscribe.js';
import {Uploads} from './controllers/Uploads.js';
import {Mfa} from './controllers/Mfa.js';
import {McpConsent} from './controllers/McpConsent.js';
import {Users} from './controllers/Users.js';
import {Webhooks} from './controllers/Webhooks.js';
import {Workflows} from './controllers/Workflows.js';
import {Config} from './controllers/Config.js';
import {prisma} from './database/prisma.js';
import {
  ErrorCode,
  type FieldError,
  HttpException,
  isZodError,
  toErrorResponse,
  ValidationError,
} from './exceptions/index.js';
import * as S3Service from './services/S3Service.js';
import {verifyConfigurationSets} from './services/SESService.js';
import {serveMcp} from './mcp/index.js';
import {requestIdMiddleware} from './middleware/requestId.js';
import {databaseRequestLogger} from './middleware/requestLogger.js';
import {logger, requestLogger} from './utils/logger.js';
import {Server} from './utils/routing.js';

/** Response headers a browser may read from the public endpoints. */
const EXPOSED_HEADERS = 'X-Request-ID, Retry-After, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset';

/** Requests without attachments, such as a campaign's HTML, may be this large whatever the attachment limit. */
const MIN_BODY_LIMIT = 50 * 1024 * 1024;

const server = new (class extends Server {
  public constructor() {
    super();

    // Requests arrive through the bundled nginx, and often a proxy such as Traefik before it
    this.app.set('trust proxy', 'loopback, uniquelocal');

    // Specify that we need raw json for the webhook
    this.app.use('/webhooks/incoming/stripe', raw({type: 'application/json'}));

    // Set the content-type to JSON for any request coming from AWS SNS
    this.app.use(function (req, res, next) {
      if (req.get('x-amz-sns-message-type')) {
        req.headers['content-type'] = 'application/json';
      }
      next();
    });

    this.app.use(serveMcp());

    this.app.use(json({limit: Math.max(MIN_BODY_LIMIT, maxMessageBytes())}));
    this.app.use(cookies());
    this.app.use(helmet());

    this.app.use(requestIdMiddleware);

    // Log all requests and responses with request ID (console/file logs)
    this.app.use(requestLogger);

    this.app.use(databaseRequestLogger);

    const allowedOrigins = ALLOWED_ORIGINS;

    // Public API endpoints that should allow all origins
    const publicApiPaths = ['/v1', '/v1/track', '/v1/send'];

    signale.info('CORS configuration', {
      environment: NODE_ENV,
      allowedOrigins: allowedOrigins.map(o => (o instanceof RegExp ? o.toString() : o)),
      publicApiPaths,
    });

    // Apply restrictive CORS to all routes EXCEPT public API endpoints
    this.app.use((req, res, next) => {
      const isPublicApi = publicApiPaths.some(path => req.path === path || req.path.startsWith(path + '/'));

      if (isPublicApi) {
        res.set({
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, Idempotency-Key',
          'Access-Control-Expose-Headers': EXPOSED_HEADERS,
        });
        if (req.method === 'OPTIONS') {
          return res.sendStatus(200);
        }
        return next();
      }

      cors({
        origin: (origin, callback) => {
          // Allow requests with no origin (e.g., mobile apps, curl, server-to-server)
          if (!origin) {
            return callback(null, true);
          }

          if (isAllowedOrigin(origin)) {
            callback(null, true);
          } else {
            signale.warn('CORS request rejected', {
              origin,
              allowedOrigins: allowedOrigins.map(o => (o instanceof RegExp ? o.toString() : o)),
              hint: 'If using HTTPS, ensure USE_HTTPS=true is set in your environment variables',
            });
            // Reject the CORS request by passing false (don't send CORS headers)
            callback(null, false);
          }
        },
        credentials: true,
      })(req, res, next);
    });

    this.app.use(morgan(NODE_ENV === 'development' ? 'dev' : 'short'));

    this.addControllers([
      new Actions(),
      new Activity(),
      new Analytics(),
      new Auth(),
      new Campaigns(),
      new Oauth(),
      new Users(),
      new Mfa(),
      new McpConsent(),
      new Contacts(),
      new Domains(),
      new Emails(),
      new Projects(),
      new Segments(),
      new Templates(),
      new Unsubscribe(),
      new Uploads(),
      new Webhooks(),
      new Workflows(),
      new Events(),
      new Config(),
    ]);

    this.app.get('/health', (req, res) => {
      res.status(200).json({
        status: 'ok',
        time: Date.now(),
        environment: NODE_ENV,
        uptime: process.uptime(),
        memoryUsage: process.memoryUsage(),
      });
    });

    this.app.get('/', (_, res) => res.redirect(LANDING_URI));

    this.app.use(() => {
      throw new HttpException(404, 'Unknown route');
    });
  }
})();

server.app.use((error: Error, req: Request, res: Response, _next: NextFunction) => {
  const requestId = res.locals.requestId;
  const endpoint = `${req.method} ${req.path}`;

  // JSON parsing errors (from express.json() middleware)
  if (error instanceof SyntaxError && 'body' in error) {
    logger.warn('JSON parsing failed', {endpoint, contentType: req.get('content-type')}, res);

    return res.status(400).json(
      toErrorResponse(400, ErrorCode.VALIDATION_ERROR, 'Invalid JSON in request body', {
        requestId,
        suggestion: 'Ensure your request body is valid JSON and Content-Type header is set to "application/json".',
      }),
    );
  }

  if (isZodError(error)) {
    const fieldErrors: FieldError[] = error.issues.map(err => ({
      field: err.path.join('.'),
      message: err.message,
      code: err.code,
    }));

    let suggestion = 'Please check the API documentation for the correct request format.';
    if (fieldErrors.some(e => e.code === 'invalid_type')) {
      suggestion =
        'One or more fields have incorrect types. Check that strings are quoted, numbers are unquoted, and booleans are true/false.';
    } else if (fieldErrors.some(e => e.message.includes('required'))) {
      suggestion = 'Required fields are missing. Ensure all required fields are included in your request.';
    }

    logger.warn(
      'Validation failed',
      {endpoint, fieldCount: fieldErrors.length, fields: fieldErrors.map(e => e.field)},
      res,
    );

    return res.status(422).json(
      toErrorResponse(422, ErrorCode.VALIDATION_ERROR, 'Request validation failed', {
        requestId,
        errors: fieldErrors,
        suggestion,
      }),
    );
  }

  if (error instanceof HttpException) {
    const {code: statusCode, errorCode} = error;

    if (statusCode >= 500) {
      logger.error(error.message, error, {endpoint, errorCode, statusCode}, res);
    } else {
      logger.warn(error.message, {endpoint, errorCode, statusCode}, res);
    }

    return res.status(statusCode).json(
      toErrorResponse(statusCode, errorCode, error.message, {
        requestId,
        errors: error instanceof ValidationError ? error.errors : undefined,
        details: error.details,
      }),
    );
  }

  logger.error('Unexpected error occurred', error, {endpoint}, res);

  res
    .status(500)
    .json(toErrorResponse(500, ErrorCode.INTERNAL_SERVER_ERROR, 'An unexpected error occurred', {requestId}));
});

// Global error handlers to prevent server crashes
process.on('unhandledRejection', (reason, promise) => {
  signale.error('Unhandled Promise Rejection:', reason);
  signale.error('Promise:', promise);
  // Don't exit the process - just log the error
});

process.on('uncaughtException', error => {
  signale.error('Uncaught Exception:', error);
  // Don't exit the process - just log the error
});

void prisma.$connect().then(async () => {
  server.app.listen(PORT, '0.0.0.0', error => {
    // Express hands a failed start, such as a port in use, to this callback instead of throwing it
    if (error) throw error;
    signale.success('[HTTPS] Ready on', PORT);
  });

  // Feature matrix
  const features = [
    {
      name: 'Billing (Stripe)',
      enabled: STRIPE_ENABLED,
      details: STRIPE_ENABLED ? 'Stripe billing enabled' : 'No Stripe keys configured',
    },
    {
      name: 'File uploads (S3)',
      enabled: S3_ENABLED,
      details: S3_ENABLED ? 'S3 storage enabled' : 'S3 credentials missing',
    },
    {name: 'SMTP relay', enabled: SMTP_ENABLED, details: SMTP_ENABLED ? 'SMTP server enabled' : 'SMTP disabled'},
    {
      name: 'OAuth - GitHub',
      enabled: GITHUB_OAUTH_ENABLED,
      details: GITHUB_OAUTH_ENABLED ? 'GitHub login enabled' : 'GitHub OAuth not configured',
    },
    {
      name: 'OAuth - Google',
      enabled: GOOGLE_OAUTH_ENABLED,
      details: GOOGLE_OAUTH_ENABLED ? 'Google login enabled' : 'Google OAuth not configured',
    },
    {
      name: 'OAuth - Authentik',
      enabled: AUTHENTIK_OAUTH_ENABLED,
      details: AUTHENTIK_OAUTH_ENABLED ? 'Authentik login enabled' : 'Authentik OAuth not configured',
    },
    {
      name: 'Captcha (Turnstile)',
      enabled: TURNSTILE_ENABLED,
      details: TURNSTILE_ENABLED ? 'Turnstile on login and signup' : 'Turnstile keys not configured',
    },
    {
      name: 'Two-factor authentication',
      enabled: TWO_FACTOR_ENABLED,
      details: TWO_FACTOR_ENABLED
        ? `Authenticator apps${PASSKEYS_AVAILABLE ? ' and passkeys' : ''} for password logins`
        : 'TWO_FACTOR_ENABLED not set',
    },
    {
      name: 'Hosted MCP server',
      enabled: MCP_ENABLED,
      details: MCP_ENABLED ? `AI apps connect to ${MCP_URI}/mcp` : 'MCP_URI not set',
    },
    {
      name: 'Tracking toggle',
      enabled: TRACKING_TOGGLE_ENABLED,
      details: TRACKING_TOGGLE_ENABLED
        ? 'Per-project tracking toggle enabled'
        : 'Always tracking or always no-tracking',
    },
    {
      name: 'Platform emails',
      enabled: PLUNK_ENABLED,
      details: PLUNK_ENABLED ? 'Platform email notifications enabled' : 'PLUNK_API_KEY not configured',
    },
    {
      name: 'API rate limiting',
      enabled: RATE_LIMIT_ENABLED,
      details: RATE_LIMIT_ENABLED
        ? `track ${RATE_LIMIT_TRACK_PER_SECOND}/s, send ${RATE_LIMIT_SEND_PER_SECOND}/s, contacts ${RATE_LIMIT_CONTACTS_PER_SECOND}/s`
        : 'Disabled via RATE_LIMIT_ENABLED=false',
    },
  ];

  const rows = features.map(f => ({
    Feature: f.name,
    Enabled: f.enabled ? '✅' : '❌',
  }));

  console.table(rows);

  if (S3_ENABLED) {
    try {
      await S3Service.initializeBucket();
    } catch (error) {
      signale.error('[S3] Failed to initialize bucket:', error);
      signale.warn('[S3] File uploads may not work properly');
    }
  }

  void verifyConfigurationSets();
});
