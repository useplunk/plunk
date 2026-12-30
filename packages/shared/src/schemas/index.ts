import {CampaignAudienceType, TemplateType, TrackingMode, WorkflowStepType, WorkflowTriggerType} from '@plunk/db/enums';
import type {WorkflowThrottleOptions} from '@plunk/types';
import {CONTACT_SUBSCRIPTION_STATUSES, SNOOZE_DURATIONS} from '@plunk/types';
import {z} from 'zod';

import type {FilterCondition} from '../operators.js';
import {API_KEY_RESOURCES, API_KEY_ROLL_WINDOWS} from '../api-key-permissions.js';
import type {ApiKeyPermissions} from '../api-key-permissions.js';
import {maxAttachmentBase64Length, maxAttachmentCount, maxAttachmentSizeMb} from '../attachments.js';
import {
  MAX_SCHEDULE_DAYS,
  MAX_THROTTLE_WINDOW_SECONDS,
  MIN_THROTTLE_WINDOW_SECONDS,
  parseDuration,
} from '../delivery.js';
import {normalizeDomain} from '../domain.js';
import {DURATION_UNITS, durationToMs, WORKFLOW_CONDITION_OPERATORS} from '../operators.js';

const literalSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);
type Literal = z.infer<typeof literalSchema>;
export type Json = Literal | {[key: string]: Json} | Json[];
const jsonSchema: z.ZodType<Json> = z.lazy(() => z.union([literalSchema, z.array(jsonSchema), z.record(z.string(), jsonSchema)]));

// Any 8-4-4-4-12 hex id, as zod 3 accepted; zod 4's uuid() also checks the version and variant bits
const uuid = z.guid({error: issue => (issue.code === 'invalid_format' ? 'Invalid UUID' : undefined)});
const email = z.string().email();
const required = z.string().min(1);

/** An optional setting; null means the same as leaving it out. */
const optionalFlag = z
  .boolean()
  .nullish()
  .transform(value => value ?? undefined);

/** A switch that takes any value callers send for "yes", such as the string "true". */
const lenientFlag = z.preprocess(value => (value == null ? undefined : Boolean(value)), z.boolean().optional()) as unknown as z.ZodType<
  boolean | undefined,
  boolean | null | undefined
>;

/** A filter tree. SegmentService.validateCondition in the API checks what is in it, for every caller. */
const filterCondition = z.custom<FilterCondition>();

export const UtilitySchemas = {
  id: z.object({
    id: uuid,
  }),
  email: z.object({
    email,
  }),
} as const;

/**
 * A second-factor answer: a 6-digit authenticator code or a recovery code (xxxxx-xxxxx). The API
 * tells them apart by shape, so one field accepts both.
 */
const mfaCode = z.string().trim().min(6, 'Enter the code from your authenticator app').max(32, 'That code is too long');

/**
 * What the browser returns for a passkey. Only the envelope is checked here: the WebAuthn library
 * parses and verifies the signed parts.
 */
const passkeyResponse = z.looseObject({
  id: z.string().min(1).max(2048),
  rawId: z.string().min(1).max(2048),
  type: z.literal('public-key'),
  response: z.looseObject({}),
  clientExtensionResults: z.looseObject({}),
});

/** A passkey's answer as sent to the API, before the WebAuthn library has checked it. */
export type PasskeyResponse = z.infer<typeof passkeyResponse>;

/** One answer to the second step: a typed code, or a passkey. */
const secondFactor = {code: mfaCode.optional(), passkey: passkeyResponse.optional()};

const hasOneFactor = (value: {code?: unknown; passkey?: unknown}) =>
  (value.code === undefined) !== (value.passkey === undefined);
const ONE_FACTOR_MESSAGE = 'Enter a code or use a passkey';

const passkeyName = z.string().trim().min(1, 'Enter a name').max(64, 'Use at most 64 characters');

export const PASSWORD_MIN_LENGTH = 6;

const password = z.string().min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`);

export const AuthenticationSchemas = {
  login: z.object({
    email,
    password,
    // Cloudflare Turnstile token; only checked when the instance has Turnstile configured
    captchaToken: z.string().optional(),
  }),
  signup: z.object({
    email,
    password,
    captchaToken: z.string().optional(),
  }),
  verifyEmail: z.object({
    token: z.string().length(64, 'Invalid verification token'),
  }),
  requestPasswordReset: z.object({
    email,
  }),
  resetPassword: z.object({
    token: z.string().length(64, 'Invalid reset token'),
    newPassword: password,
  }),
  loginMfa: z
    .object({challenge: z.string().length(64, 'Your sign-in expired. Log in again.'), ...secondFactor})
    .refine(hasOneFactor, ONE_FACTOR_MESSAGE),
  loginMfaPasskey: z.object({
    challenge: z.string().length(64, 'Your sign-in expired. Log in again.'),
  }),
} as const;

export const UserSchemas = {
  changePassword: z.object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: password,
  }),
  /** Starts a passkey prompt for a change to 2FA. The password is checked before the browser asks. */
  mfaPassword: z.object({
    password: z.string().min(1, 'Enter your password'),
  }),
  /** Adds a factor. The first one needs only the password, a later one also an existing factor. */
  mfaAddFactor: z.object({
    password: z.string().min(1, 'Enter your password'),
    ...secondFactor,
  }),
  /** Confirms a new authenticator app with its first code. */
  mfaTotpVerify: z.object({
    code: z
      .string()
      .transform(value => value.replace(/\s/g, ''))
      .pipe(z.string().regex(/^\d{6}$/, 'Enter the 6-digit code from your app')),
  }),
  /** Confirms a new passkey with the credential the browser made. */
  mfaPasskeyVerify: z.object({
    passkey: passkeyResponse,
    name: passkeyName,
  }),
  mfaPasskeyRename: z.object({
    name: passkeyName,
  }),
  /** Re-authentication for turning 2FA off, removing a factor or replacing recovery codes. */
  mfaConfirm: z
    .object({password: z.string().min(1, 'Enter your password'), ...secondFactor})
    .refine(hasOneFactor, ONE_FACTOR_MESSAGE),
} as const;

// Zero-width / bidi / formatting characters that render invisibly and aren't normalized away by NFKC.
const invisibleCharRegex =
  /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\u3164\uFEFF\uFFA0]/u;

const projectName = z
  .string()
  .min(1)
  .max(100)
  .refine(val => !invisibleCharRegex.test(val), {
    message: 'Name contains invisible or formatting characters',
  })
  .refine(val => val.normalize('NFC') === val.normalize('NFKC'), {
    message: 'Name contains decorative or look-alike characters. Use plain letters and numbers.',
  });

export const ProjectSchemas = {
  create: z.object({
    name: projectName,
  }),
  update: z.object({
    name: projectName.optional(),
    tracking: z.nativeEnum(TrackingMode).optional(),
    language: z
      .string()
      .regex(/^[a-z]{2}(-[A-Z]{2})?$/)
      .optional(),
  }),
} as const;

/** The largest CSV file a contact import takes. */
export const MAX_IMPORT_FILE_MB = 5;

export const ContactSchemas = {
  /** An upsert: without `subscribed`, an existing contact keeps its state and a new one is subscribed. */
  create: z.object({
    email: z.string().trim().min(1),
    subscribed: optionalFlag,
    data: jsonSchema.optional(),
  }),
  update: z.object({
    email: z.string().trim().min(1).optional(),
    subscribed: z.boolean().optional(),
    data: jsonSchema.optional(),
  }),
  bulkAction: z.discriminatedUnion('mode', [
    z.object({
      mode: z.literal('ids'),
      contactIds: z.array(uuid).min(1).max(1000),
    }),
    z.object({
      mode: z.literal('query'),
      filter: z
        .object({
          search: z.string().max(255).optional(),
          status: z.enum(CONTACT_SUBSCRIPTION_STATUSES).optional(),
          subscribed: z.boolean().optional(),
        })
        .default({}),
      excludeIds: z.array(uuid).max(10000).optional(),
    }),
  ]),
  lookup: z.object({
    emails: z.array(z.string()).min(1).max(500),
  }),
  /**
   * Body of the recipient-facing snooze endpoint. A closed enum rather than a date: the
   * endpoint is unauthenticated, so the set of states a stranger can put a contact into stays
   * small. The values double as i18n key suffixes on the snooze page.
   */
  snooze: z.object({
    duration: z.enum(SNOOZE_DURATIONS),
  }),
} as const;

export const SegmentSchemas = {
  create: z.object({
    name: required,
    description: z.string().nullish(),
    type: z.enum(['DYNAMIC', 'STATIC']).nullish(),
    condition: filterCondition.nullish(),
    trackMembership: optionalFlag,
  }),
  update: z.object({
    name: z.string().optional(),
    description: z.string().nullish(),
    condition: filterCondition.optional(),
    trackMembership: z.boolean().optional(),
  }),
  addMembers: z.object({
    emails: z.array(z.string()).min(1),
    createMissing: lenientFlag,
    subscribed: optionalFlag,
  }),
  removeMembers: z.object({
    emails: z.array(z.string()).min(1),
  }),
};

export const TemplateSchemas = {
  create: z.object({
    name: required,
    description: z.string().nullish(),
    subject: required,
    body: required,
    from: required,
    fromName: z.string().nullish(),
    replyTo: z.string().nullish(),
    type: z.nativeEnum(TemplateType).nullish(),
    tracking: z.boolean().nullish(),
  }),
  update: z.object({
    name: z.string().optional(),
    description: z.string().nullish(),
    subject: z.string().optional(),
    body: z.string().optional(),
    from: z.string().optional(),
    fromName: z.string().nullish(),
    replyTo: z.string().nullish(),
    type: z.nativeEnum(TemplateType).optional(),
    tracking: z.boolean().nullish(),
  }),
  // Bulk operation payload for POST /templates/bulk-update. The only supported
  // operation is `delete: true`; the object shape lets further operations stack onto
  // the same endpoint without changing the request callers already depend on. Keep
  // this as the single source of truth for what the endpoint accepts.
  bulkUpdate: z.object({
    ids: z.array(uuid).min(1).max(1000),
    delete: z.boolean().optional(),
  }),
};

const throttleWindow = z.string().transform((value, ctx) => {
  const seconds = parseDuration(value);

  if (seconds === null) {
    ctx.addIssue({code: z.ZodIssueCode.custom, message: 'Use a duration like "30m", "24h" or "7d"'});
    return z.NEVER;
  }

  if (seconds < MIN_THROTTLE_WINDOW_SECONDS || seconds > MAX_THROTTLE_WINDOW_SECONDS) {
    ctx.addIssue({code: z.ZodIssueCode.custom, message: 'The throttle window must be between 1 minute and 365 days'});
    return z.NEVER;
  }

  return seconds;
});

/**
 * A field a workflow throttle counts by, resolved per execution like a condition's field:
 * event data, contact data or a contact property.
 */
const workflowThrottleKey = z
  .string()
  .max(255)
  .regex(/^(event|data|contact)\.[\w.-]+$/, 'Use a field such as "event.orgId" or "data.plan"');

/**
 * `throttle` on a workflow: the same value as `delivery.throttle` on POST /v1/send, except
 * that `key` is a field path and there is no `scope`. Normalised to `{windowSeconds, key}`;
 * `null` turns the throttle off.
 */
const workflowThrottle = z
  // The "24h" shorthand is read as {window: "24h"}, so a bad value reports which field is wrong
  .preprocess(
    value => (typeof value === 'string' ? {window: value} : value),
    z
      .object({
        window: throttleWindow.optional(),
        key: workflowThrottleKey.optional(),
      })
      .strict()
      .refine(value => value.window !== undefined || value.key !== undefined, {
        message: 'Set a window, a key or both',
      })
      .transform(({window, key}) => ({windowSeconds: window ?? null, key: key ?? null}))
      .nullable(),
  ) as z.ZodType<WorkflowThrottleOptions | null, string | {window?: string; key?: string} | null>;

/** A step's position or config: any JSON value but an empty one. */
const stepJson = jsonSchema.refine(Boolean, 'Required');

export const WorkflowSchemas = {
  create: z.object({
    name: required,
    description: z.string().nullish(),
    eventName: required,
    allowReentry: optionalFlag,
    throttle: workflowThrottle.optional(),
    enabled: optionalFlag,
  }),
  update: z.object({
    name: z.string().optional(),
    description: z.string().nullish(),
    // SCHEDULE exists in the database but nothing runs such a workflow, so it can't be chosen
    triggerType: z.enum([WorkflowTriggerType.EVENT, WorkflowTriggerType.MANUAL]).optional(),
    triggerConfig: jsonSchema.optional(),
    enabled: z.boolean().optional(),
    allowReentry: z.boolean().optional(),
    throttle: workflowThrottle.optional(),
  }),
  addStep: z.object({
    type: z.nativeEnum(WorkflowStepType),
    name: required,
    position: stepJson,
    config: stepJson,
    templateId: z.string().nullish(),
    autoConnect: lenientFlag,
  }),
  updateStep: z.object({
    name: z.string().optional(),
    position: jsonSchema.optional(),
    config: jsonSchema.optional(),
    templateId: z.string().nullish(),
  }),
  // Payload for POST /workflows/:id/transitions/:transitionId/insert-step.
  // Mirrors `addStep` minus `autoConnect` (the transition being split already
  // determines both sides of the wiring) and with an optional position, since
  // the builder lays the graph out with dagre anyway.
  insertStep: z.object({
    type: z.nativeEnum(WorkflowStepType),
    name: required,
    position: jsonSchema.optional(),
    config: stepJson,
    templateId: z.string().nullish(),
  }),
  createTransition: z.object({
    fromStepId: required,
    toStepId: required,
    condition: jsonSchema.optional(),
    priority: z.number().int().nullish(),
  }),
  startExecution: z.object({
    contactId: required,
    context: jsonSchema.optional(),
  }),
  // Bulk operation payload for POST /workflows/bulk-update. The only supported
  // operation is `delete: true`; mirrors `TemplateSchemas.bulkUpdate`.
  bulkUpdate: z.object({
    ids: z.array(uuid).min(1).max(1000),
    delete: z.boolean().optional(),
  }),
};

/** The longest a step can wait, for a delay or an event. */
export const MAX_STEP_WAIT_DAYS = 365;
export const MAX_CONDITION_BRANCHES = 20;
export const WEBHOOK_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

export const WorkflowStepConfigSchemas = {
  sendEmail: z.object({
    templateId: uuid,
    recipient: z
      .object({
        type: z.enum(['CONTACT', 'CUSTOM']),
        customEmail: email.optional(),
      })
      .refine(
        data => {
          if (data.type === 'CUSTOM') {
            return !!data.customEmail;
          }
          return true;
        },
        {
          message: 'Custom email is required when recipient type is CUSTOM',
        },
      )
      .optional(),
  }),
  delay: z
    .object({
      amount: z.number().positive(),
      unit: z.enum(DURATION_UNITS),
    })
    .refine(data => durationToMs(data.amount, data.unit) <= durationToMs(MAX_STEP_WAIT_DAYS, 'days'), {
      message: `Delay cannot exceed ${MAX_STEP_WAIT_DAYS} days`,
    }),
  waitForEvent: z.object({
    eventName: z.string().min(1),
    // 0 or omitted waits with no time limit
    timeout: z
      .number()
      .nonnegative()
      .max(
        durationToMs(MAX_STEP_WAIT_DAYS, 'days') / 1000,
        `Timeout cannot exceed ${MAX_STEP_WAIT_DAYS} days (31,536,000 seconds)`,
      )
      .optional(),
  }),
  condition: z.union([
    // Legacy binary condition (if/else)
    z.object({
      field: z.string().min(1),
      operator: z.enum(WORKFLOW_CONDITION_OPERATORS),
      value: z.any().optional(),
    }),
    // Multi-branch condition (switch/case)
    z.object({
      mode: z.literal('multi'),
      field: z.string().min(1),
      branches: z
        .array(
          z.object({
            id: z.string().min(1),
            name: z.string().min(1),
            operator: z.enum(WORKFLOW_CONDITION_OPERATORS),
            value: z.any().optional(),
          }),
        )
        .min(1)
        .max(MAX_CONDITION_BRANCHES),
    }),
  ]),
  webhook: z.object({
    url: z.string().url(),
    method: z.enum(WEBHOOK_METHODS).default('POST'),
    headers: z.record(z.string(), z.string()).optional(),
    body: jsonSchema.optional(),
  }),
  updateContact: z
    .object({
      updates: z.record(z.string(), z.any()).optional(),
      subscriptionAction: z.enum(['none', 'subscribe', 'unsubscribe']).optional(),
    })
    .refine(
      value =>
        (value.updates && Object.keys(value.updates).length > 0) ||
        (value.subscriptionAction && value.subscriptionAction !== 'none'),
      {message: 'Provide at least one field to update or a subscription action'},
    ),
};

export const DomainSchemas = {
  create: z.object({
    projectId: uuid,
    domain: z
      .string()
      .transform(normalizeDomain)
      .pipe(z.string().min(3).max(253))
      .refine(
        value => {
          const domainRegex = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/i;
          return domainRegex.test(value);
        },
        {
          message: 'Invalid domain format',
        },
      ),
  }),
};

export const CampaignSchemas = {
  create: z.object({
    name: z.string().min(1),
    description: z.string().optional(),
    subject: z.string().min(1),
    body: z.string().min(1),
    from: email,
    fromName: z.string().max(100).nullish(),
    replyTo: email.nullish(),
    type: z.nativeEnum(TemplateType).default(TemplateType.MARKETING),
    tracking: z.boolean().nullish(),
    audienceType: z.nativeEnum(CampaignAudienceType),
    audienceCondition: filterCondition.optional(),
    segmentId: uuid.optional(),
  }),
  /** Body of POST /campaigns/:id/send. Without a time the campaign goes out now. */
  send: z.object({
    scheduledFor: z.union([z.string(), z.number()]).nullish(),
  }),
  update: z.object({
    name: z.string().optional(),
    description: z.string().nullish(),
    subject: z.string().optional(),
    body: z.string().optional(),
    from: z.string().optional(),
    fromName: z.string().nullish(),
    replyTo: z.string().nullish(),
    type: z.nativeEnum(TemplateType).optional(),
    tracking: z.boolean().nullish(),
    audienceType: z.nativeEnum(CampaignAudienceType).optional(),
    audienceCondition: filterCondition.nullish(),
    segmentId: z.string().nullish(),
  }),
  sendTest: z.object({
    email,
  }),
  // Bulk operation payload for POST /campaigns/bulk-update.
  //
  // Two modes, and exactly one of them per request:
  // - `delete: true` bulk-deletes (drafts only, enforced server-side).
  // - `archived: true | false` archives or restores the selection.
  // Mirrors `TemplateSchemas.bulkUpdate` and stays open-ended so further bulk
  // operations can stack onto the same endpoint without changing the request shape
  // callers already depend on. The mutual exclusion is enforced in
  // CampaignService.bulkUpdate rather than here, so it comes back in the same error
  // envelope as the ownership and status guards.
  bulkUpdate: z.object({
    ids: z.array(uuid).min(1).max(1000),
    delete: z.boolean().optional(),
    archived: z.boolean().optional(),
  }),
} as const;

/**
 * The dates the API has always accepted (zod 3's datetime check, with leap years): seconds are
 * optional and the offset may leave out its colon. zod 4's own check refuses both.
 */
const ISO_DATETIME = new RegExp(
  '^((\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|(02)-(0[1-9]|1\\d|2[0-8])))' +
    'T([01]\\d|2[0-3]):[0-5]\\d(:[0-5]\\d(\\.\\d+)?)?(Z|[+-]\\d{2}:?\\d{2})$',
);

/**
 * `delivery.at`: an ISO 8601 date with a timezone, at most MAX_SCHEDULE_DAYS ahead. Parses to
 * a Date, or to undefined when it is not in the future, so the email goes out now.
 */
const scheduledAt = z
  .string()
  .regex(ISO_DATETIME, 'Use an ISO 8601 date with a timezone, e.g. 2026-11-01T09:00:00Z')
  .transform((value, ctx) => {
    const at = new Date(value);
    // A minute of leeway so a client clock slightly ahead of ours is not refused at the limit
    const latest = Date.now() + MAX_SCHEDULE_DAYS * 24 * 60 * 60 * 1000 + 60 * 1000;

    if (at.getTime() > latest) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Emails can be scheduled up to ${MAX_SCHEDULE_DAYS} days ahead`,
      });
      return z.NEVER;
    }

    return at.getTime() > Date.now() ? at : undefined;
  });

export const DeliverySchemas = {
  /**
   * `delivery` on POST /v1/send. Normalised on parse: `at` becomes a Date (or is dropped when
   * it is not in the future, so the email goes out now), and `throttle` always comes out as
   * `{windowSeconds, key?, scope}` with `windowSeconds: null` meaning "once, ever".
   */
  delivery: z
    .object({
      at: scheduledAt.optional(),
      throttle: z
        .union([
          throttleWindow.transform(windowSeconds => ({
            windowSeconds: windowSeconds as number | null,
            key: undefined as string | undefined,
            scope: 'recipient' as 'recipient' | 'project',
          })),
          z
            .object({
              window: throttleWindow.optional(),
              key: z.string().min(1).max(255).optional(),
              scope: z.enum(['recipient', 'project']).default('recipient'),
            })
            .strict()
            .transform(({window, key, scope}) => ({windowSeconds: window ?? null, key, scope})),
        ])
        .optional(),
    })
    .strict(),
} as const;

export const EmailSchemas = {
  /** POST /emails/first */
  first: z.object({domain: z.string().min(1).transform(normalizeDomain)}),
  /** GET /emails/:id/attachments/:index */
  attachment: z.object({id: uuid, index: z.coerce.number().int().min(0).max(999)}),
  /** PATCH /emails/:id: move a scheduled email; a time not in the future sends it now */
  reschedule: z.object({
    delivery: z.object({at: scheduledAt}).strict(),
  }),
} as const;

export const ActionSchemas = {
  track: z.object({
    event: z.string().min(1),
    email,
    subscribed: z.boolean().optional(),
    data: jsonSchema.optional(),
  }),
  send: z
    .object({
      to: z.union([
        email, // Simple email string (backward compatible)
        z.object({
          name: z.string().optional(),
          email: email,
        }),
        z.array(
          z.union([
            email,
            z.object({
              name: z.string().optional(),
              email: email,
            }),
          ]),
        ),
      ]),
      subject: z
        .string()
        .min(1)
        .max(998)
        .regex(/^[^\r\n]*$/, 'Subject contains invalid characters')
        .optional(),
      body: z.string().min(1).optional(),
      template: uuid.optional(),
      subscribed: z.boolean().optional(),
      name: z.string().optional(),
      from: z
        .union(
          [
            email, // Simple email string (backward compatible)
            z.object({
              name: z
                .string()
                .regex(/^[^\r\n]*$/, 'Name contains invalid characters')
                .optional(),
              email: email,
            }),
          ],
          {
            error: issue =>
              issue.code === 'invalid_union'
                ? 'Invalid "from" field. Expected a valid email string (e.g., "hello@example.com") or an object with an email field and optional name (e.g., {email: "hello@example.com", name: "My App"})'
                : undefined,
          },
        )
        .optional(),
      reply: email.optional(),
      tracking: z.boolean().optional(),
      headers: z
        .record(
          // The field-name rule of RFC 5322 §3.6.8 (printable ASCII but the colon), which the send also enforces
          z.string().regex(/^[\x21-\x39\x3B-\x7E]+$/, 'Header key contains invalid characters'),
          z
            .string()
            .max(998)
            .regex(/^[^\r\n]*$/, 'Header value contains invalid characters'),
        )
        .optional(),
      data: jsonSchema.optional(),
      attachments: z
        .array(
          z
            .object({
              filename: z
                .string()
                .min(1)
                .max(255)
                .regex(/^[^\r\n"]+$/, 'Filename contains invalid characters'),
              content: z.string().min(1), // Base64 encoded file content
              // Goes verbatim into the part's Content-Type header, so a line break would inject headers
              contentType: z
                .string()
                .min(1)
                .max(255)
                .regex(/^[^\x00-\x1f\x7f]+$/, 'Content type contains invalid characters'),
              contentId: z
                .string()
                .min(1)
                .max(255)
                .regex(/^[^<>\r\n]+$/, 'Content ID cannot contain <, >, \\r, or \\n')
                .optional(),
              disposition: z.enum(['attachment', 'inline']).default('attachment'),
            })
            .refine(data => data.disposition !== 'inline' || !!data.contentId, {
              message: 'Content ID is required when disposition is inline',
              path: ['contentId'],
            }),
        )
        .optional(),
      delivery: DeliverySchemas.delivery.optional(),
    })
    .superRefine((data, ctx) => {
      if (!data.template && !(data.subject && data.body)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Either template ID or both subject and body are required',
          path: ['template'],
        });
      }

      // A throttle is tracked per template. An inline send has none, so it must name the
      // notification itself; throttling the whole recipient instead would silently hold back
      // unrelated emails.
      if (data.delivery?.throttle && !data.template && !data.delivery.throttle.key) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Sends without a template need delivery.throttle.key to name what is being throttled',
          path: ['delivery', 'throttle', 'key'],
        });
      }

      if (data.attachments && data.attachments.length > 0) {
        const maxCount = maxAttachmentCount();
        if (data.attachments.length > maxCount) {
          ctx.addIssue({
            code: 'too_big',
            origin: 'array',
            maximum: maxCount,
            inclusive: true,
            message: `Array must contain at most ${maxCount} element(s)`,
            path: ['attachments'],
          });
        }

        const totalBase64Length = data.attachments.reduce((sum, att) => sum + att.content.length, 0);
        if (totalBase64Length > maxAttachmentBase64Length()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Total attachment size must not exceed ${maxAttachmentSizeMb()}MB`,
            path: ['attachments'],
          });
        }
      }
    }),
  verify: z.object({
    email,
  }),
} as const;

export const BillingLimitSchemas = {
  update: z.object({
    workflows: z.coerce.number().int().positive().nullable(),
    campaigns: z.coerce.number().int().positive().nullable(),
    transactional: z.coerce.number().int().positive().nullable(),
    inbound: z.coerce.number().int().positive().nullable(),
  }),
} as const;

export const McpSchemas = {
  /** What a user allows an AI app when they connect it. */
  connect: z
    .object({
      allProjects: z.boolean(),
      projectIds: z.array(uuid).max(1000).default([]),
      readOnly: z.boolean(),
      canCreateProjects: z.boolean(),
    })
    .refine(access => access.allProjects || access.projectIds.length > 0 || access.canCreateProjects, {
      message: 'Choose at least one project',
      path: ['projectIds'],
    }),
} as const;

export type McpConnectionInput = z.infer<typeof McpSchemas.connect>;

export const MembershipSchemas = {
  addMember: z.object({
    email,
    role: z.enum(['ADMIN', 'MEMBER']).default('MEMBER'),
  }),
  updateRole: z.object({
    role: z.enum(['ADMIN', 'MEMBER']),
  }),
} as const;

const apiKeyName = z
  .string()
  .trim()
  .min(1, 'Give the key a name')
  .max(64, 'Use at most 64 characters')
  .refine(val => !invisibleCharRegex.test(val), {message: 'Name contains invisible or formatting characters'});

const apiKeyPermissions = z
  .record(z.string(), z.enum(['read', 'write']))
  .superRefine((value, ctx) => {
    for (const [resource, level] of Object.entries(value)) {
      const known = API_KEY_RESOURCES.find(r => r.id === resource);
      if (!known) {
        ctx.addIssue({code: z.ZodIssueCode.custom, message: `Unknown resource: ${resource}`});
      } else if (!(known.levels as readonly string[]).includes(level)) {
        ctx.addIssue({code: z.ZodIssueCode.custom, message: `${known.label} can only be set to read`});
      }
    }
  })
  .transform(value => value as ApiKeyPermissions);

// An empty list would mean "no domain allowed"; refusing it keeps "all domains" an explicit null.
const apiKeyDomainIds = z.array(uuid).min(1, 'Choose at least one domain').max(100);

const requirePermissionsWhenCustom = (
  value: {fullAccess?: boolean; permissions?: ApiKeyPermissions},
  ctx: z.RefinementCtx,
) => {
  if (value.fullAccess === false && (!value.permissions || Object.keys(value.permissions).length === 0)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['permissions'],
      message: 'Give the key access to at least one resource',
    });
  }
};

export const ApiKeySchemas = {
  keyParams: z.object({
    id: uuid,
    keyId: uuid,
  }),
  list: z.object({
    status: z.enum(['active', 'revoked']).default('active'),
  }),
  create: z
    .object({
      name: apiKeyName,
      fullAccess: z.boolean().default(true),
      permissions: apiKeyPermissions.optional(),
      domainIds: apiKeyDomainIds.nullish(),
      expiresAt: z.coerce
        .date()
        .refine(date => date.getTime() > Date.now(), {message: 'The expiry date must be in the future'})
        .nullish(),
    })
    .superRefine(requirePermissionsWhenCustom),
  update: z
    .object({
      name: apiKeyName.optional(),
      fullAccess: z.boolean().optional(),
      permissions: apiKeyPermissions.optional(),
      // null lifts the domain limit; omit it to keep the current one
      domainIds: apiKeyDomainIds.nullable().optional(),
    })
    .superRefine(requirePermissionsWhenCustom),
  roll: z.object({
    oldKeyExpiresIn: z.enum(API_KEY_ROLL_WINDOWS).default('24h'),
  }),
  revoke: z.object({
    reason: z.string().trim().max(200, 'Use at most 200 characters').optional(),
  }),
  stepUp: z.object(secondFactor).refine(hasOneFactor, ONE_FACTOR_MESSAGE),
} as const;
