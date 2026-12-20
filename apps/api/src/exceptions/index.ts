import {ErrorCode, type ErrorResponse, type FieldError} from '@plunk/types';
import type {ZodError} from 'zod';

export {ErrorCode, type ErrorResponse, type FieldError};

/**
 * Whether a request failed validation. Not `instanceof ZodError`: the schemas live in @plunk/shared, and an install
 * can give it a copy of zod of its own, as the production image does, where the MCP server's zod 4 is the shared one.
 */
export function isZodError(error: unknown): error is ZodError {
  return error instanceof Error && error.name === 'ZodError' && Array.isArray((error as ZodError).issues);
}

/** The code an error gets when it was thrown without one. */
function codeForStatus(status: number): ErrorCode {
  switch (status) {
    case 401:
      return ErrorCode.UNAUTHORIZED;
    case 403:
      return ErrorCode.FORBIDDEN;
    case 404:
      return ErrorCode.RESOURCE_NOT_FOUND;
    case 409:
      return ErrorCode.CONFLICT;
    case 422:
      return ErrorCode.VALIDATION_ERROR;
    case 429:
      return ErrorCode.RATE_LIMIT_EXCEEDED;
    default:
      return status >= 500 ? ErrorCode.INTERNAL_SERVER_ERROR : ErrorCode.BAD_REQUEST;
  }
}

/** A hint for fixing the request, for codes where there is a useful one. */
const SUGGESTIONS: Partial<Record<ErrorCode, string>> = {
  [ErrorCode.INVALID_API_KEY]:
    'Verify your API key is correct and starts with "sk_" for secret keys or "pk_" for public keys.',
  [ErrorCode.MISSING_AUTH]: 'Include an Authorization header with format: "Authorization: Bearer YOUR_API_KEY"',
  [ErrorCode.FORBIDDEN]:
    'This action requires additional permissions. Check that you have access to this resource or contact support.',
  [ErrorCode.TEMPLATE_NOT_FOUND]:
    'Ensure the template ID is correct and belongs to your project. You can list available templates via the API.',
  [ErrorCode.VALIDATION_ERROR]: 'Check the "errors" array for specific field-level validation issues.',
  [ErrorCode.RATE_LIMIT_EXCEEDED]:
    'You have exceeded the rate limit. Wait a moment before retrying, or upgrade your plan.',
  [ErrorCode.BILLING_LIMIT_EXCEEDED]:
    'The project has reached its billing limit for this kind of email. Raise the limit or upgrade in the dashboard.',
  [ErrorCode.PROJECT_DISABLED]: 'Your project has been disabled. Contact support for assistance.',
  [ErrorCode.IDEMPOTENCY_KEY_REUSED]:
    'This Idempotency-Key was already used, so the request was refused rather than performed twice. Generate a new key for a genuinely new request.',
  [ErrorCode.INTERNAL_SERVER_ERROR]:
    'This is an internal server error. Please contact support with the request ID if the issue persists.',
};

/** The response body for an error: every API error has this shape. */
export function toErrorResponse(
  status: number,
  code: ErrorCode,
  message: string,
  extra: {requestId?: string; errors?: FieldError[]; details?: Record<string, unknown>; suggestion?: string} = {},
): ErrorResponse {
  return {
    success: false,
    error: {
      code,
      message,
      statusCode: status,
      requestId: extra.requestId,
      errors: extra.errors,
      details: extra.details,
      suggestion: extra.suggestion ?? SUGGESTIONS[code],
    },
    timestamp: new Date().toISOString(),
  };
}

/**
 * Base HTTP exception with support for error codes and structured data
 */
export class HttpException extends Error {
  public readonly errorCode: ErrorCode;

  /** @param errorCode Defaults to the generic code for the status, e.g. 404 RESOURCE_NOT_FOUND */
  public constructor(
    public readonly code: number,
    message: string,
    errorCode?: ErrorCode,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = this.constructor.name;
    this.errorCode = errorCode ?? codeForStatus(code);
  }
}

/**
 * Resource not found (404)
 */
export class NotFound extends HttpException {
  /**
   * Construct a new NotFound exception
   * @param resource The type of resource that was not found
   * @param id Optional resource identifier to include in the message
   */
  public constructor(resource: string, id?: string) {
    const message = id ? `${resource} with ID "${id}" was not found` : `That ${resource.toLowerCase()} was not found`;

    // Map common resources to specific error codes
    const errorCodeMap: Record<string, ErrorCode> = {
      contact: ErrorCode.CONTACT_NOT_FOUND,
      template: ErrorCode.TEMPLATE_NOT_FOUND,
      campaign: ErrorCode.CAMPAIGN_NOT_FOUND,
      workflow: ErrorCode.WORKFLOW_NOT_FOUND,
    };

    const errorCode = errorCodeMap[resource.toLowerCase()] || ErrorCode.RESOURCE_NOT_FOUND;

    super(404, message, errorCode, {resource, id});
  }
}

/**
 * Forbidden - user is not allowed to perform this action (403)
 */
export class NotAllowed extends HttpException {
  /**
   * Construct a new NotAllowed exception
   * @param msg Custom error message
   * @param reason Optional reason for the forbidden action
   */
  public constructor(msg = 'You are not allowed to perform this action', reason?: string) {
    super(403, msg, ErrorCode.FORBIDDEN, reason ? {reason} : undefined);
  }
}

/**
 * The project is disabled, so it may not be changed (403)
 */
export class ProjectDisabled extends HttpException {
  public constructor() {
    super(403, 'This project has been disabled. Please contact support for assistance.', ErrorCode.PROJECT_DISABLED);
  }
}

/**
 * Unauthorized - user needs to authenticate (401)
 */
export class NotAuthenticated extends HttpException {
  public constructor(message = 'You need to be authenticated to do this') {
    super(401, message, ErrorCode.UNAUTHORIZED);
  }
}

/**
 * Validation error with field-level details (422)
 */
export class ValidationError extends HttpException {
  /**
   * Construct a new ValidationError exception
   * @param errors Array of field-level validation errors
   * @param message Optional override for the main error message
   */
  public constructor(
    public readonly errors: FieldError[],
    message = 'Validation failed',
  ) {
    super(422, message, ErrorCode.VALIDATION_ERROR);
  }
}

/**
 * Conflict - resource already exists or state conflict (409)
 */
export class ConflictError extends HttpException {
  public constructor(message: string, details?: Record<string, unknown>, errorCode = ErrorCode.CONFLICT) {
    super(409, message, errorCode, details);
  }
}

/**
 * Rate limit exceeded (429)
 */
export class RateLimitError extends HttpException {
  public constructor(message = 'Rate limit exceeded. Please try again later.', retryAfter?: number) {
    super(429, message, ErrorCode.RATE_LIMIT_EXCEEDED, retryAfter ? {retryAfter} : undefined);
  }
}

/**
 * Bad request - generic client error (400)
 */
export class BadRequest extends HttpException {
  public constructor(message: string, errorCode = ErrorCode.BAD_REQUEST, details?: Record<string, unknown>) {
    super(400, message, errorCode, details);
  }
}
