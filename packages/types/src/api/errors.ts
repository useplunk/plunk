/**
 * Machine-readable error codes, the `error.code` of every API error response. Clients branch on
 * these, so a code's meaning must not change; the wiki's errors page lists them all.
 */
export enum ErrorCode {
  // Authentication & Authorization (401-403)
  UNAUTHORIZED = 'UNAUTHORIZED',
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  MISSING_AUTH = 'MISSING_AUTH',
  INVALID_API_KEY = 'INVALID_API_KEY',
  FORBIDDEN = 'FORBIDDEN',
  PROJECT_ACCESS_DENIED = 'PROJECT_ACCESS_DENIED',
  PROJECT_DISABLED = 'PROJECT_DISABLED',
  EMAIL_VERIFICATION_REQUIRED = 'EMAIL_VERIFICATION_REQUIRED',
  API_KEY_REVOKED = 'API_KEY_REVOKED',
  API_KEY_EXPIRED = 'API_KEY_EXPIRED',
  API_KEY_PERMISSION_DENIED = 'API_KEY_PERMISSION_DENIED',
  API_KEY_DOMAIN_NOT_ALLOWED = 'API_KEY_DOMAIN_NOT_ALLOWED',
  DASHBOARD_ONLY = 'DASHBOARD_ONLY',
  STEP_UP_REQUIRED = 'STEP_UP_REQUIRED',

  // Resource Errors (404-409)
  RESOURCE_NOT_FOUND = 'RESOURCE_NOT_FOUND',
  CONTACT_NOT_FOUND = 'CONTACT_NOT_FOUND',
  TEMPLATE_NOT_FOUND = 'TEMPLATE_NOT_FOUND',
  CAMPAIGN_NOT_FOUND = 'CAMPAIGN_NOT_FOUND',
  WORKFLOW_NOT_FOUND = 'WORKFLOW_NOT_FOUND',
  CONFLICT = 'CONFLICT',
  IDEMPOTENCY_KEY_REUSED = 'IDEMPOTENCY_KEY_REUSED',
  EMAIL_NOT_SCHEDULED = 'EMAIL_NOT_SCHEDULED',

  // Validation & Input Errors (400, 422)
  BAD_REQUEST = 'BAD_REQUEST',
  VALIDATION_ERROR = 'VALIDATION_ERROR',

  // Rate Limiting & Billing (429)
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  BILLING_LIMIT_EXCEEDED = 'BILLING_LIMIT_EXCEEDED',

  // Server Errors (500+)
  INTERNAL_SERVER_ERROR = 'INTERNAL_SERVER_ERROR',
}

/** A field that failed validation, in a VALIDATION_ERROR response. */
export interface FieldError {
  /** Dot-notation path, e.g. "email" or "data.firstName" */
  field: string;
  message: string;
  /** The validator's code, e.g. "invalid_type" */
  code: string;
  /** The value that was sent, for type errors */
  received?: unknown;
}

/** The body of every API error response. */
export interface ErrorResponse {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    statusCode: number;
    requestId?: string;
    /** Field-level problems, for VALIDATION_ERROR */
    errors?: FieldError[];
    details?: Record<string, unknown>;
    suggestion?: string;
  };
  timestamp: string;
}
