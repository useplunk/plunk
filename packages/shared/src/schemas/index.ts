import {CampaignAudienceType, TemplateType, TrackingMode, WorkflowStepType, WorkflowTriggerType} from '@plunk/db';
import type {FilterCondition, FilterGroup} from '@plunk/types';
import {CONTACT_SUBSCRIPTION_STATUSES, SNOOZE_DURATIONS} from '@plunk/types';
import {z} from 'zod';

import {API_KEY_RESOURCES, API_KEY_ROLL_WINDOWS} from '../api-key-permissions.js';
import type {ApiKeyPermissions} from '../api-key-permissions.js';
import {
  MAX_SCHEDULE_DAYS,
  MAX_THROTTLE_WINDOW_SECONDS,
  MIN_THROTTLE_WINDOW_SECONDS,
  parseDuration,
} from '../delivery.js';
import {normalizeDomain} from '../domain.js';

const literalSchema = z.union([z.string(), z.number(), z.boolean(), z.null(), z.date()]);
type Literal = z.infer<typeof literalSchema>;
type Json = Literal | {[key: string]: Json} | Json[];
const jsonSchema: z.ZodType<Json> = z.lazy(() => z.union([literalSchema, z.array(jsonSchema), z.record(jsonSchema)]));

const uuid = z.string().uuid();
const email = z.string().email();

export const UtilitySchemas = {
  id: z.object({
    id: uuid,
  }),
  email: z.object({
    email,
  }),
  pagination: z.object({
    page: z
      .union([z.number(), z.string()])
      .transform(value => parseInt(value as string, 10))
      .nullish()
      .transform(value => value ?? 1),
    limit: z
      .union([z.number(), z.string()])
      .transform(value => parseInt(value as string, 10))
      .nullish()
      .transform(value => value ?? 20),
    sort: z.enum(['alphabetical', 'latest']).default('latest'),
  }),
  query: z.object({
    query: z.string().min(3),
    filters: z
      .union([z.array(z.string()), z.string()])
      .transform(value => (Array.isArray(value) ? value : value.split('_').filter(Boolean)))
      .optional()
      .default([]),
  }),
} as const;

/**
 * A second-factor answer: a 6-digit authenticator code or a recovery code (xxxxx-xxxxx). The API
 * tells them apart by shape, so one field accepts both.
 */
const mfaCode = z.string().trim().min(6, 'Enter the code from your authenticator app').max(32, 'That code is too long');

export const AuthenticationSchemas = {
  login: z.object({
    email,
    password: z.string().min(6),
    // Cloudflare Turnstile token; only checked when the instance has Turnstile configured
    captchaToken: z.string().optional(),
  }),
  signup: z.object({
    email,
    password: z.string().min(6),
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
    newPassword: z.string().min(6, 'Password must be at least 6 characters'),
  }),
  loginMfa: z.object({
    challenge: z.string().length(64, 'Your sign-in expired. Log in again.'),
    code: mfaCode,
  }),
} as const;

export const UserSchemas = {
  changePassword: z.object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string().min(6, 'Password must be at least 6 characters'),
  }),
  mfaTotpStart: z.object({
    password: z.string().min(1, 'Enter your password'),
  }),
  /** Confirms a new authenticator app with its first code. */
  mfaTotpVerify: z.object({
    code: z
      .string()
      .transform(value => value.replace(/\s/g, ''))
      .pipe(z.string().regex(/^\d{6}$/, 'Enter the 6-digit code from your app')),
  }),
  /** Re-authentication for turning 2FA off or replacing recovery codes. */
  mfaConfirm: z.object({
    password: z.string().min(1, 'Enter your password'),
    code: mfaCode,
  }),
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

export const ContactSchemas = {
  create: z.object({
    email,
    subscribed: z.boolean().default(true),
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
    emails: z.array(z.string().email()).min(1).max(500),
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

const segmentFilterSchema = z.object({
  field: z.string().min(1),
  operator: z.enum([
    'equals',
    'notEquals',
    'contains',
    'notContains',
    'greaterThan',
    'lessThan',
    'greaterThanOrEqual',
    'lessThanOrEqual',
    'exists',
    'notExists',
    'within',
    'olderThan',
    'triggered',
    'triggeredWithin',
    'triggeredOlderThan',
    'notTriggered',
    'notTriggeredWithin',
    'memberOfSegment',
    'notMemberOfSegment',
  ]),
  value: z.any().optional(),
  unit: z.enum(['days', 'hours', 'minutes']).optional(),
});

const filterGroupSchema: z.ZodType<FilterGroup> = z.lazy(() =>
  z.object({
    filters: z.array(segmentFilterSchema),
    conditions: filterConditionSchema.optional(),
  }),
);

const filterConditionSchema: z.ZodType<FilterCondition> = z.lazy(() =>
  z.object({
    logic: z.enum(['AND', 'OR']),
    groups: z.array(filterGroupSchema).min(1),
  }),
);

export const SegmentSchemas = {
  filter: segmentFilterSchema,
  filterGroup: filterGroupSchema,
  filterCondition: filterConditionSchema,
  create: z.object({
    name: z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    type: z.enum(['DYNAMIC', 'STATIC']).default('DYNAMIC'),
    condition: filterConditionSchema.optional(),
    trackMembership: z.boolean().default(false),
  }),
  update: z.object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).optional(),
    type: z.enum(['DYNAMIC', 'STATIC']).optional(),
    condition: filterConditionSchema.optional(),
    trackMembership: z.boolean().optional(),
  }),
  members: z.object({
    emails: z.array(z.string().email()).min(1).max(500),
    createMissing: z.boolean().optional(),
    subscribed: z.boolean().optional(),
  }),
};

export const TemplateSchemas = {
  create: z.object({
    name: z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    subject: z.string().min(1),
    body: z.string().min(1),
    from: email,
    fromName: z.string().max(100).nullish(),
    replyTo: email.nullish(),
    type: z.nativeEnum(TemplateType).default('MARKETING'),
  }),
  update: z.object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).optional(),
    subject: z.string().min(1).optional(),
    body: z.string().min(1).optional(),
    from: email.optional(),
    fromName: z.string().max(100).nullish(),
    replyTo: email.nullish(),
    type: z.nativeEnum(TemplateType).optional(),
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

/**
 * `throttle` on a workflow create or update, as clients send it. The API validates and
 * normalises it with WorkflowThrottleSchemas.throttle.
 */
const workflowThrottleInput = z
  .union([z.string(), z.object({window: z.string().optional(), key: z.string().optional()})])
  .nullable()
  .optional();

export const WorkflowSchemas = {
  create: z.object({
    name: z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    eventName: z.string().min(1),
    allowReentry: z.boolean().optional(),
    throttle: workflowThrottleInput,
    enabled: z.boolean().default(false),
  }),
  update: z.object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).optional(),
    triggerType: z.nativeEnum(WorkflowTriggerType).optional(),
    triggerConfig: jsonSchema.optional(),
    enabled: z.boolean().optional(),
    allowReentry: z.boolean().optional(),
    throttle: workflowThrottleInput,
  }),
  addStep: z.object({
    type: z.nativeEnum(WorkflowStepType),
    name: z.string().min(1).max(100),
    position: jsonSchema,
    config: jsonSchema,
    templateId: uuid.optional(),
    autoConnect: z.boolean().optional(),
  }),
  updateStep: z.object({
    name: z.string().min(1).max(100).optional(),
    position: jsonSchema.optional(),
    config: jsonSchema.optional(),
    templateId: uuid.optional().nullable(),
  }),
  // Payload for POST /workflows/:id/transitions/:transitionId/insert-step.
  // Mirrors `addStep` minus `autoConnect` (the transition being split already
  // determines both sides of the wiring) and with an optional position, since
  // the builder lays the graph out with dagre anyway.
  insertStep: z.object({
    type: z.nativeEnum(WorkflowStepType),
    name: z.string().min(1).max(100),
    position: jsonSchema.optional(),
    config: jsonSchema,
    templateId: uuid.optional(),
  }),
  createTransition: z.object({
    fromStepId: uuid,
    toStepId: uuid,
    condition: jsonSchema.optional(),
    priority: z.number().int().min(0).default(0),
  }),
  startExecution: z.object({
    contactId: uuid,
    context: jsonSchema.optional(),
  }),
  // Bulk operation payload for POST /workflows/bulk-update. The only supported
  // operation is `delete: true`; mirrors `TemplateSchemas.bulkUpdate`.
  bulkUpdate: z.object({
    ids: z.array(uuid).min(1).max(1000),
    delete: z.boolean().optional(),
  }),
};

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
      unit: z.enum(['minutes', 'hours', 'days']),
    })
    .refine(
      data => {
        const maxMinutes = 365 * 24 * 60;
        const maxHours = 365 * 24;
        const maxDays = 365;

        if (data.unit === 'minutes') return data.amount <= maxMinutes;
        if (data.unit === 'hours') return data.amount <= maxHours;
        if (data.unit === 'days') return data.amount <= maxDays;
        return true;
      },
      {
        message: 'Delay cannot exceed 365 days',
      },
    ),
  waitForEvent: z.object({
    eventName: z.string().min(1),
    // 0 or omitted waits with no time limit
    timeout: z.number().nonnegative().max(31536000, 'Timeout cannot exceed 365 days (31,536,000 seconds)').optional(),
  }),
  condition: z.union([
    // Legacy binary condition (if/else)
    z.object({
      field: z.string().min(1),
      operator: z.enum([
        'equals',
        'notEquals',
        'contains',
        'notContains',
        'greaterThan',
        'lessThan',
        'greaterThanOrEqual',
        'lessThanOrEqual',
        'exists',
        'notExists',
      ]),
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
            operator: z.enum([
              'equals',
              'notEquals',
              'contains',
              'notContains',
              'greaterThan',
              'lessThan',
              'greaterThanOrEqual',
              'lessThanOrEqual',
              'exists',
              'notExists',
            ]),
            value: z.any().optional(),
          }),
        )
        .min(1)
        .max(20),
    }),
  ]),
  webhook: z.object({
    url: z.string().url(),
    method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).default('POST'),
    headers: z.record(z.string()).optional(),
    body: jsonSchema.optional(),
  }),
  updateContact: z
    .object({
      updates: z.record(z.any()).optional(),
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
  projectId: z.object({
    projectId: uuid,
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
    audienceType: z.nativeEnum(CampaignAudienceType),
    audienceCondition: filterConditionSchema.optional(),
    segmentId: uuid.optional(),
  }),
  schedule: z.object({
    scheduledFor: z.string(),
  }),
  update: z.object({
    name: z.string().optional(),
    description: z.string().optional(),
    subject: z.string().optional(),
    body: z.string().optional(),
    from: z.string().optional(),
    fromName: z.string().max(100).nullish(),
    replyTo: z.string().nullish(),
    type: z.nativeEnum(TemplateType).optional(),
    audienceType: z.nativeEnum(CampaignAudienceType).optional(),
    audienceCondition: filterConditionSchema.optional(),
    segmentId: z.string().optional(),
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

const throttleWindow = z
  .string()
  .transform((value, ctx) => {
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
 * `delivery.at`: an ISO 8601 date with a timezone, at most MAX_SCHEDULE_DAYS ahead. Parses to
 * a Date, or to undefined when it is not in the future, so the email goes out now.
 */
const scheduledAt = z
  .string()
  .datetime({offset: true, message: 'Use an ISO 8601 date with a timezone, e.g. 2026-11-01T09:00:00Z'})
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

/**
 * A field a workflow throttle counts by, resolved per execution like a condition's field:
 * event data, contact data or a contact property.
 */
const workflowThrottleKey = z
  .string()
  .max(255)
  .regex(/^(event|data|contact)\.[\w.-]+$/, 'Use a field such as "event.orgId" or "data.plan"');

export const WorkflowThrottleSchemas = {
  /**
   * `throttle` on a workflow: the same value as `delivery.throttle` on POST /v1/send, except
   * that `key` is a field path and there is no `scope`. Normalised to `{windowSeconds, key}`;
   * `null` turns the throttle off.
   */
  throttle: z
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
    ),
} as const;

export const EmailSchemas = {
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
      subject: z.string().min(1).max(998).regex(/^[^\r\n]*$/, 'Subject contains invalid characters').optional(),
      body: z.string().min(1).optional(),
      template: uuid.optional(),
      subscribed: z.boolean().optional(),
      name: z.string().optional(),
      from: z
        .union(
          [
            email, // Simple email string (backward compatible)
            z.object({
              name: z.string().regex(/^[^\r\n]*$/, 'Name contains invalid characters').optional(),
              email: email,
            }),
          ],
          {
            errorMap: (issue, ctx) => {
              if (issue.code === z.ZodIssueCode.invalid_union) {
                return {
                  message:
                    'Invalid "from" field. Expected a valid email string (e.g., "hello@example.com") or an object with an email field and optional name (e.g., {email: "hello@example.com", name: "My App"})',
                };
              }
              return {message: ctx.defaultError};
            },
          },
        )
        .optional(),
      reply: email.optional(),
      headers: z
        .record(
          z.string().regex(/^[^\r\n]+$/, 'Header key contains invalid characters'),
          z.string().max(998).regex(/^[^\r\n]*$/, 'Header value contains invalid characters'),
        )
        .optional(),
      data: jsonSchema.optional(),
      attachments: z
        .array(
          z.object({
            filename: z.string().min(1).max(255).regex(/^[^\r\n"]+$/, 'Filename contains invalid characters'),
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
        .max(Number(process.env['MAX_ATTACHMENTS_COUNT'] ?? 10))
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
        const maxSizeMb = Number(process.env['MAX_ATTACHMENT_SIZE_MB'] ?? 10);
        const maxBase64Length = Math.floor((maxSizeMb * 1024 * 1024 * 4) / 3);
        const totalBase64Length = data.attachments.reduce((sum, att) => sum + att.content.length, 0);
        if (totalBase64Length > maxBase64Length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Total attachment size must not exceed ${maxSizeMb}MB`,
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
    ctx.addIssue({code: z.ZodIssueCode.custom, path: ['permissions'], message: 'Give the key access to at least one resource'});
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
  stepUp: z.object({
    code: mfaCode,
  }),
} as const;
