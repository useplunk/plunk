import type {Campaign, Contact} from '@plunk/db';
import {CampaignAudienceType, CampaignStatus, EmailSourceType, EmailStatus, Prisma, TemplateType} from '@plunk/db';
import {ARCHIVABLE_CAMPAIGN_STATUSES, type CampaignSchemas, compileTemplate} from '@plunk/shared';
import type {CampaignListResponse, CampaignRecipient, CampaignRecipientType, CampaignStats, CursorPaginatedResponse} from '@plunk/types';
import type {FilterCondition} from '@plunk/shared';
import signale from 'signale';
import type {z} from 'zod';

import {fromPrismaJson, toPrismaJson} from '../database/json.js';
import type {ApiKeyDomainRestriction} from '../middleware/authContext.js';
import type {CampaignBatchJobData} from '../jobs/jobData.js';
import {prisma} from '../database/prisma.js';
import {redis} from '../database/redis.js';
import {ErrorCode, HttpException} from '../exceptions/index.js';
import type {ListSort} from '../utils/listSort.js';
import {buildEmailFieldsUpdate} from '../utils/modelUpdate.js';

import {BillingLimitService} from './BillingLimitService.js';
import {DomainService} from './DomainService.js';
import {buildEmailHeaders, classifyEmail} from './EmailHeaderService.js';
import {EmailService} from './EmailService.js';
import {NtfyService} from './NtfyService.js';
import {ProjectService} from './ProjectService.js';
import {QueueService} from './QueueService.js';
import {templateVariables} from './templateVariables.js';
import {SegmentService} from './SegmentService.js';
import {Keys} from './keys.js';
import {STRIPE_ENABLED} from '../app/constants.js';
import {sendRawEmail} from './SESService.js';

const BATCH_SIZE = 500; // Number of emails to process per batch

/** What every recipient-list query selects: the email row's delivery facts plus the address. */
interface RecipientRow {
  id: string;
  contactId: string;
  email: string;
  status: EmailStatus;
  sentAt: Date | null;
  deliveredAt: Date | null;
  openedAt: Date | null;
  clickedAt: Date | null;
  bouncedAt: Date | null;
  complainedAt: Date | null;
  unsubscribedAt: Date | null;
  opens: number;
  clicks: number;
  error: string | null;
}

/** Never the body, headers or attachments: those are the heavy columns and say nothing per recipient. */
const RECIPIENT_COLUMNS = Prisma.sql`e."id", e."contactId", c."email", e."status", e."sentAt", e."deliveredAt",
  e."openedAt", e."clickedAt", e."bouncedAt", e."complainedAt", e."unsubscribedAt", e."opens", e."clicks", e."error"`;

const isoOrNull = (date: Date | null): string | null => (date ? date.toISOString() : null);

function toRecipient(row: RecipientRow, occurredAt: Date): CampaignRecipient {
  return {
    emailId: row.id,
    contactId: row.contactId,
    email: row.email,
    occurredAt: occurredAt.toISOString(),
    status: row.status,
    sentAt: isoOrNull(row.sentAt),
    deliveredAt: isoOrNull(row.deliveredAt),
    openedAt: isoOrNull(row.openedAt),
    clickedAt: isoOrNull(row.clickedAt),
    bouncedAt: isoOrNull(row.bouncedAt),
    complainedAt: isoOrNull(row.complainedAt),
    unsubscribedAt: isoOrNull(row.unsubscribedAt),
    opens: row.opens,
    clicks: row.clicks,
    error: row.error,
  };
}

export class CampaignService {
  public static async create(projectId: string, data: z.input<typeof CampaignSchemas.create>): Promise<Campaign> {
    if (data.audienceType === CampaignAudienceType.SEGMENT) {
      if (!data.segmentId) {
        throw new HttpException(400, 'Segment ID is required for SEGMENT audience type');
      }

      const segment = await prisma.segment.findFirst({
        where: {
          id: data.segmentId,
          projectId,
        },
      });

      if (!segment) {
        throw new HttpException(404, 'Segment not found');
      }
    }

    if (data.audienceCondition) {
      SegmentService.validateCondition(data.audienceCondition);
    }

    const campaign = await prisma.campaign.create({
      data: {
        projectId,
        name: data.name,
        description: data.description,
        subject: data.subject,
        body: data.body,
        from: data.from,
        fromName: data.fromName,
        replyTo: data.replyTo,
        type: data.type ?? TemplateType.MARKETING,
        audienceType: data.audienceType,
        audienceCondition: toPrismaJson(data.audienceCondition || null),
        segmentId: data.segmentId,
        status: CampaignStatus.DRAFT,
        totalRecipients: 0, // Will be updated below
      },
      include: {
        project: {
          select: {name: true},
        },
      },
    });

    const recipientCount = await this.getRecipientCount(projectId, campaign);
    const updatedCampaign = await prisma.campaign.update({
      where: {id: campaign.id},
      data: {totalRecipients: recipientCount},
    });

    await NtfyService.notifyCampaignCreated(campaign.name, campaign.project.name, projectId);

    return updatedCampaign;
  }

  public static async update(projectId: string, campaignId: string, data: z.infer<typeof CampaignSchemas.update>): Promise<Campaign> {
    const campaign = await this.get(projectId, campaignId);

    if (campaign.status !== CampaignStatus.DRAFT && campaign.status !== CampaignStatus.SCHEDULED) {
      throw new HttpException(400, 'Cannot update campaign that is sending or has been sent');
    }

    const updateData: Prisma.CampaignUpdateInput = buildEmailFieldsUpdate(data) as Prisma.CampaignUpdateInput;

    if (data.type !== undefined) {
      updateData.type = data.type;
    }

    if (data.audienceType !== undefined) {
      updateData.audienceType = data.audienceType;
    }

    if (data.audienceCondition !== undefined) {
      if (data.audienceCondition) {
        SegmentService.validateCondition(data.audienceCondition);
      }
      updateData.audienceCondition = toPrismaJson(data.audienceCondition || null);
    }

    if (data.segmentId !== undefined) {
      if (campaign.status === CampaignStatus.SCHEDULED) {
        throw new HttpException(400, 'Cannot change segment for scheduled campaigns');
      }

      if (data.segmentId) {
        const segment = await prisma.segment.findFirst({
          where: {id: data.segmentId, projectId},
        });
        if (!segment) {
          throw new HttpException(404, 'Segment not found');
        }
        updateData.segment = {connect: {id: data.segmentId}};
      } else {
        updateData.segment = {disconnect: true};
      }
      // Remove segmentId from updateData to avoid conflict with relation field
      delete (updateData as Record<string, unknown>).segmentId;
    }

    const updatedCampaign = await prisma.campaign.update({
      where: {id: campaignId},
      data: updateData,
    });

    // If audience-related fields changed and campaign is still a draft, recalculate totalRecipients
    const audienceChanged =
      data.audienceType !== undefined || data.segmentId !== undefined || data.audienceCondition !== undefined;

    if (audienceChanged && updatedCampaign.status === CampaignStatus.DRAFT) {
      const recipientCount = await this.getRecipientCount(projectId, updatedCampaign);
      return prisma.campaign.update({
        where: {id: campaignId},
        data: {totalRecipients: recipientCount},
      });
    }

    return updatedCampaign;
  }

  public static async get(projectId: string, campaignId: string): Promise<Campaign> {
    const campaign = await prisma.campaign.findFirst({
      where: {
        id: campaignId,
        projectId,
      },
      include: {
        segment: true,
      },
    });

    if (!campaign) {
      throw new HttpException(404, 'Campaign not found');
    }

    return campaign;
  }

  /**
   * List campaigns for a project.
   *
   * Scoped to unarchived campaigns unless `archived` is explicitly true. This default is
   * what every caller wants -- the dashboard list, and the "copy from a previous campaign"
   * picker, which should not offer something the user has filed away -- so archiving is
   * enforced here rather than left to each call site to remember.
   */
  public static async list(
    projectId: string,
    options: {
      status?: CampaignStatus;
      search?: string;
      archived?: boolean;
      page?: number;
      pageSize?: number;
      sort?: ListSort;
    } = {},
  ): Promise<CampaignListResponse> {
    const {
      status,
      search,
      archived = false,
      page = 1,
      pageSize = 20,
      sort = {field: 'createdAt', direction: 'desc'},
    } = options;
    const skip = (page - 1) * pageSize;

    const where: Prisma.CampaignWhereInput = {
      projectId,
      archived,
      ...(status ? {status} : {}),
      ...(search
        ? {
            OR: [
              {name: {contains: search, mode: 'insensitive' as const}},
              {subject: {contains: search, mode: 'insensitive' as const}},
              {from: {contains: search, mode: 'insensitive' as const}},
            ],
          }
        : {}),
    };

    const [campaigns, total, archivedTotal] = await Promise.all([
      prisma.campaign.findMany({
        where,
        include: {
          segment: true,
        },
        orderBy: {[sort.field]: sort.direction} as Prisma.CampaignOrderByWithRelationInput,
        skip,
        take: pageSize,
      }),
      prisma.campaign.count({where}),
      // How many archived campaigns the project has, ignoring the page, the search and the
      // status filter -- the list only offers its Archived toggle once this is non-zero, so
      // it has to be an unfiltered figure. Skipped entirely when already listing the archive,
      // where `total` is the same number. Covered by the (projectId, archived) index prefix.
      archived ? Promise.resolve(null) : prisma.campaign.count({where: {projectId, archived: true}}),
    ]);

    return {
      data: campaigns,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      archivedCount: archivedTotal ?? total,
    };
  }

  /**
   * Archive or restore a campaign.
   *
   * Archiving only affects whether the campaign shows up in the default list. It leaves the
   * status, the materialized counters, the emails and every analytics figure untouched, and
   * `get()` deliberately still returns archived campaigns so a bookmarked link keeps working.
   */
  public static async setArchived(projectId: string, campaignId: string, archived: boolean): Promise<Campaign> {
    const campaign = await prisma.campaign.findFirst({
      where: {id: campaignId, projectId},
      select: {id: true, status: true, archived: true},
    });

    if (!campaign) {
      throw new HttpException(404, 'Campaign not found');
    }

    if (archived && !ARCHIVABLE_CAMPAIGN_STATUSES.includes(campaign.status)) {
      throw new HttpException(
        400,
        `Can only archive draft, sent or cancelled campaigns. This one is ${campaign.status.toLowerCase()}.`,
      );
    }

    // Already in the requested state: return it rather than burning a write. Makes the
    // endpoint idempotent, which matters for the list's undo affordance.
    if (campaign.archived === archived) {
      return this.get(projectId, campaignId);
    }

    return prisma.campaign.update({
      where: {id: campaignId},
      data: {archived},
    });
  }

  public static async delete(projectId: string, campaignId: string): Promise<void> {
    const campaign = await prisma.campaign.findUnique({
      where: {id: campaignId, projectId},
      include: {
        project: {
          select: {name: true},
        },
      },
    });

    if (!campaign) {
      throw new HttpException(404, 'Campaign not found');
    }

    if (campaign.status !== CampaignStatus.DRAFT) {
      throw new HttpException(400, 'Can only delete draft campaigns');
    }

    await prisma.campaign.delete({
      where: {id: campaignId},
    });

    await NtfyService.notifyCampaignDeleted(campaign.name, campaign.project.name, projectId);
  }

  /**
   * Apply a bulk operation to multiple campaigns at once.
   *
   * The payload is intentionally open-ended (a single endpoint) so future bulk
   * operations can stack on the same operation. Two modes are supported, and exactly
   * one may be used per request: `delete: true` (bulk delete) and
   * `archived: true | false` (bulk archive / restore).
   *
   * Atomicity: every selected campaign must belong to the requesting project AND
   * every one of them must be a DRAFT. Both checks plus the `deleteMany` are
   * folded into a single Prisma transaction, so a partial bulk delete is
   * impossible — either every selected campaign is removed, or the whole
   * operation rolls back.
   *
   * Guards mirror the single-campaign `delete()` above:
   * - 404 if any id is missing from this project (foreign / cross-project id).
   * - 400 if any selected campaign is not a DRAFT (only drafts are deletable;
   *   SCHEDULED / SENDING / SENT / CANCELLED campaigns are rejected, exactly as
   *   the single delete path does). Non-deletable campaigns are not silently
   *   skipped — the whole operation rolls back.
   */
  public static async bulkUpdate(
    projectId: string,
    options: {ids: string[]; delete?: boolean; archived?: boolean},
  ): Promise<{deleted?: number; updated?: number}> {
    const {ids, delete: shouldDelete, archived} = options;

    // The two modes mean opposite things for the same selection, so refuse rather than
    // silently letting one win.
    if (shouldDelete && archived !== undefined) {
      throw new HttpException(400, 'Cannot delete and archive in the same request');
    }

    // Dedup defensively — the schema permits the same id twice and we don't
    // want duplicates inflating the ownership / row counts below.
    const uniqueIds = Array.from(new Set(ids));

    if (uniqueIds.length === 0) {
      return {updated: 0};
    }

    if (shouldDelete) {
      return prisma.$transaction(async tx => {
        // 1. Ownership / project-scope check. Cross-project leaks are the main
        //    thing this endpoint must defend against.
        const owned = await tx.campaign.findMany({
          where: {id: {in: uniqueIds}, projectId},
          select: {id: true, status: true},
        });

        if (owned.length !== uniqueIds.length) {
          throw new HttpException(404, 'One or more campaigns not found in this project');
        }

        // 2. Reject the whole bulk delete if ANY selected campaign is not a
        //    DRAFT. Mirrors the single delete() guard — no partial wipes.
        const nonDraft = owned.filter(c => c.status !== CampaignStatus.DRAFT);

        if (nonDraft.length > 0) {
          const count = nonDraft.length;
          throw new HttpException(
            400,
            `Can only delete draft campaigns: ${count} of the selected campaign${
              count === 1 ? ' is' : 's are'
            } not a draft.`,
          );
        }

        const result = await tx.campaign.deleteMany({
          where: {id: {in: uniqueIds}, projectId},
        });

        return {deleted: result.count};
      });
    }

    if (archived !== undefined) {
      return prisma.$transaction(async tx => {
        // 1. Ownership / project-scope check, exactly as the delete branch does. Cross-project
        //    leaks are the main thing this endpoint must defend against.
        const owned = await tx.campaign.findMany({
          where: {id: {in: uniqueIds}, projectId},
          select: {id: true, status: true},
        });

        if (owned.length !== uniqueIds.length) {
          throw new HttpException(404, 'One or more campaigns not found in this project');
        }

        // 2. Archiving a SCHEDULED or SENDING campaign would hide something still in flight,
        //    so reject the whole batch if any selected campaign is not archivable rather than
        //    quietly skipping it. Restoring has no such constraint -- it only ever reveals.
        if (archived) {
          const notArchivable = owned.filter(c => !ARCHIVABLE_CAMPAIGN_STATUSES.includes(c.status));

          if (notArchivable.length > 0) {
            const count = notArchivable.length;
            throw new HttpException(
              400,
              `Can only archive draft, sent or cancelled campaigns: ${count} of the selected campaign${
                count === 1 ? ' is' : 's are'
              } scheduled or sending.`,
            );
          }
        }

        const result = await tx.campaign.updateMany({
          where: {id: {in: uniqueIds}, projectId},
          data: {archived},
        });

        return {updated: result.count};
      });
    }

    // No mode supplied. Returning {updated: 0} keeps the response shape stable for a caller
    // that sends only `ids`.
    return {updated: 0};
  }

  public static async duplicate(
    projectId: string,
    campaignId: string,
    domainRestriction?: ApiKeyDomainRestriction | null,
  ): Promise<Campaign> {
    const campaign = await this.get(projectId, campaignId);

    // A key limited to some domains must not copy out a campaign that sends from another.
    if (domainRestriction) {
      await DomainService.verifyEmailDomain(campaign.from, projectId, domainRestriction);
    }

    // Create a new campaign with the same data but reset status and stats
    const duplicatedCampaign = await prisma.campaign.create({
      data: {
        projectId,
        name: `${campaign.name} (Copy)`,
        description: campaign.description,
        subject: campaign.subject,
        body: campaign.body,
        from: campaign.from,
        fromName: campaign.fromName,
        replyTo: campaign.replyTo,
        type: campaign.type,
        audienceType: campaign.audienceType,
        audienceCondition: campaign.audienceCondition as Prisma.InputJsonValue,
        segmentId: campaign.segmentId,
        status: CampaignStatus.DRAFT,
        totalRecipients: 0, // Will be updated below
        sentCount: 0,
        deliveredCount: 0,
        openedCount: 0,
        clickedCount: 0,
        bouncedCount: 0,
        complainedCount: 0,
        unsubscribedCount: 0,
      },
    });

    const recipientCount = await this.getRecipientCount(projectId, duplicatedCampaign);
    return prisma.campaign.update({
      where: {id: duplicatedCampaign.id},
      data: {totalRecipients: recipientCount},
    });
  }

  /**
   * Send campaign immediately or schedule for later
   * @param origin The API key that asked, if any: its domain limit is checked and the campaign
   *   records it as `sentByApiKeyId`. Dashboard sends pass nothing.
   */
  public static async send(
    projectId: string,
    campaignId: string,
    scheduledFor?: Date,
    origin: {apiKeyId?: string; domainRestriction?: ApiKeyDomainRestriction | null} = {},
  ): Promise<Campaign> {
    const campaign = await this.get(projectId, campaignId);

    if (campaign.status !== CampaignStatus.DRAFT && campaign.status !== CampaignStatus.SCHEDULED) {
      throw new HttpException(400, 'Campaign has already been sent or is currently sending');
    }

    // Checked here rather than in the controller so every caller gets it: the sender may have been
    // edited, or its domain unverified or removed, since the campaign was saved.
    await DomainService.verifyEmailDomain(campaign.from, projectId, origin.domainRestriction);

    const sentByApiKeyId = origin.apiKeyId ?? null;

    const recipientCount = await this.getRecipientCount(projectId, campaign);

    if (recipientCount === 0) {
      throw new HttpException(400, 'Campaign has no recipients');
    }

    // This ensures users cannot schedule campaigns that would exceed their quota
    if (STRIPE_ENABLED) {
      const limitCheck = await BillingLimitService.checkLimit(projectId, EmailSourceType.CAMPAIGN);

      if (limitCheck.limit !== null) {
        const projectedUsage = limitCheck.usage + recipientCount;

        if (projectedUsage > limitCheck.limit) {
          throw new HttpException(
            403,
            `Cannot ${scheduledFor ? 'schedule' : 'send'} campaign: would exceed billing limit. Current usage: ${limitCheck.usage}/${limitCheck.limit} emails, campaign recipients: ${recipientCount}. Upgrade your plan or reduce campaign recipients.`,
            ErrorCode.BILLING_LIMIT_EXCEEDED,
          );
        }
      }
    }

    if (scheduledFor) {
      if (scheduledFor.getTime() <= Date.now()) {
        throw new HttpException(400, 'Scheduled time must be in the future');
      }

      const updatedCampaign = await prisma.campaign.update({
        where: {id: campaignId},
        data: {
          status: CampaignStatus.SCHEDULED,
          scheduledFor,
          totalRecipients: recipientCount,
          sentByApiKeyId,
        },
        include: {
          project: {
            select: {name: true},
          },
        },
      });

      await QueueService.scheduleCampaign(campaignId, scheduledFor);

      await NtfyService.notifyCampaignScheduled(
        updatedCampaign.name,
        updatedCampaign.project.name,
        projectId,
        scheduledFor,
        recipientCount,
      );

      return updatedCampaign;
    } else {
      await this.startSending(projectId, campaignId, recipientCount, sentByApiKeyId);

      return this.get(projectId, campaignId);
    }
  }

  /**
   * Start sending: now, or when a scheduled campaign's time arrives. Only one caller can move
   * the campaign to SENDING, so two starts cannot both queue its first batch.
   *
   * @param sentByApiKeyId Omitted by the scheduled-campaign processor, which keeps what was recorded
   *   when the campaign was scheduled.
   */
  public static async startSending(
    projectId: string,
    campaignId: string,
    recipientCount?: number,
    sentByApiKeyId?: string | null,
  ): Promise<void> {
    const campaign = await this.get(projectId, campaignId);

    if (recipientCount === undefined) {
      recipientCount = await this.getRecipientCount(projectId, campaign);
    }

    const sentAt = new Date();
    const started = await prisma.campaign.updateMany({
      where: {id: campaignId, projectId, status: {in: [CampaignStatus.DRAFT, CampaignStatus.SCHEDULED]}},
      data: {
        status: CampaignStatus.SENDING,
        totalRecipients: recipientCount,
        sentAt,
        ...(sentByApiKeyId !== undefined && {sentByApiKeyId}),
      },
    });

    if (started.count === 0) {
      throw new HttpException(400, 'Campaign cannot be sent in its current status');
    }

    const project = await prisma.project.findUnique({where: {id: projectId}, select: {name: true}});
    await NtfyService.notifyCampaignSendingStarted(campaign.name, project?.name ?? '', projectId, recipientCount);

    // The first batch starts the cursor chain
    await QueueService.queueCampaignBatch({campaignId, batchNumber: 1, sendId: sentAt.getTime(), limit: BATCH_SIZE});
  }

  /**
   * Queue one batch of the audience and the batch after it. Safe to run again: contacts that
   * already have this campaign's email are skipped (in production a unique index on
   * emails(campaignId, contactId) backs this against two runs at once).
   *
   * The send ends early, closed out with what it sent, when the billing limit leaves no room
   * or the audience can no longer be built (its segment was deleted, say).
   */
  public static async processBatch({
    campaignId,
    batchNumber,
    sendId,
    limit,
    cursor,
  }: CampaignBatchJobData): Promise<void> {
    const campaign = await prisma.campaign.findUnique({where: {id: campaignId}});

    if (!campaign) {
      signale.warn(`[CAMPAIGN] Campaign ${campaignId} no longer exists, skipping batch ${batchNumber}`);
      return;
    }

    if (campaign.status !== CampaignStatus.SENDING) {
      signale.warn(`[CAMPAIGN] Campaign ${campaignId} is not in SENDING status, skipping batch ${batchNumber}`);
      return;
    }

    // A send still waiting on an email when its project was halted stays SENDING, so its next
    // batch must notice the halt itself, or it would keep queuing emails that can only fail
    const project = await ProjectService.id(campaign.projectId);
    if (project?.disabled && ProjectService.haltsPlannedWork(project.disabledReason)) {
      signale.warn(`[CAMPAIGN] Project of campaign ${campaignId} is halted, ending the send at batch ${batchNumber}`);
      await this.closeOutSend(campaignId);
      return;
    }

    let page: Awaited<ReturnType<typeof this.getRecipientsCursor>>;
    try {
      page = await this.getRecipientsCursor(campaign.projectId, campaign, limit, cursor);
    } catch (error) {
      // Retrying cannot fix an audience that no longer resolves; a database error can be retried
      if (!(error instanceof HttpException)) {
        throw error;
      }
      signale.error(`[CAMPAIGN] Audience of campaign ${campaignId} failed, ending the send: ${error.message}`);
      await this.closeOutSend(campaignId);
      return;
    }

    const transactional = campaign.type === TemplateType.TRANSACTIONAL;
    const limitCheck = await BillingLimitService.checkLimit(
      campaign.projectId,
      transactional ? EmailSourceType.TRANSACTIONAL : EmailSourceType.CAMPAIGN,
    );
    const room = !limitCheck.allowed
      ? 0
      : limitCheck.limit === null
        ? Infinity
        : Math.max(0, limitCheck.limit - limitCheck.usage);

    const alreadyQueued = new Set(
      (
        await prisma.email.findMany({
          where: {campaignId, contactId: {in: page.contacts.map(contact => contact.id)}},
          select: {contactId: true},
        })
      ).map(email => email.contactId),
    );
    const contacts = page.contacts.filter(contact => !alreadyQueued.has(contact.id));
    const toSend = contacts.slice(0, room);

    // Parse the Liquid templates once per batch rather than once per recipient. The
    // subject and body are identical for every contact, only the variables differ.
    const subjectTemplate = compileTemplate(campaign.subject);
    const bodyTemplate = compileTemplate(campaign.body);

    for (const contact of toSend) {
      try {
        const variables = templateVariables(contact);

        await EmailService.enqueue({
          kind: 'campaign',
          projectId: campaign.projectId,
          contactId: contact.id,
          campaignId: campaign.id,
          subject: subjectTemplate.render(variables),
          body: bodyTemplate.render(variables),
          from: campaign.from,
          fromName: campaign.fromName || undefined,
          replyTo: campaign.replyTo || undefined,
          transactional,
        });
      } catch (error) {
        // A unique violation is another run of this batch that got there first
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
          signale.error(`[CAMPAIGN] Failed to queue email for contact ${contact.id}:`, error);
        }
      }
    }

    if (toSend.length < contacts.length) {
      signale.warn(
        `[CAMPAIGN] Billing limit reached for project ${campaign.projectId}, ending campaign ${campaignId} early`,
      );
      await this.closeOutSend(campaignId);
      return;
    }

    if (page.hasMore && page.nextCursor) {
      await QueueService.queueCampaignBatch({
        campaignId,
        batchNumber: batchNumber + 1,
        sendId,
        limit,
        cursor: page.nextCursor,
      });
    } else {
      await this.closeOutSend(campaignId);
    }
  }

  /**
   * End a send whose batch chain is over, whether it ran to the last batch or was cut short.
   * totalRecipients is reconciled to the emails actually created first: dynamic segments are
   * re-evaluated on every batch, so contacts that left the segment mid-send were skipped, and
   * without the reconcile sentCount could never reach the original total and the campaign
   * would stay SENDING forever.
   */
  public static async closeOutSend(campaignId: string): Promise<void> {
    const actualEmailCount = await prisma.email.count({where: {campaignId}});

    await prisma.campaign.update({
      where: {id: campaignId},
      data: {totalRecipients: actualEmailCount},
    });

    await this.finalizeIfDone(campaignId);
  }

  /**
   * Stop every campaign of a project that is being stopped for good. Scheduled campaigns are
   * cancelled (re-enabling the project must not send them), and campaigns mid-send are closed
   * out with what they sent so far. Their unsent emails must already have been failed, or the
   * close-out leaves them SENDING.
   */
  public static async haltForProject(projectId: string): Promise<void> {
    const scheduled = await prisma.campaign.findMany({
      where: {projectId, status: CampaignStatus.SCHEDULED},
      select: {id: true},
    });

    if (scheduled.length > 0) {
      await prisma.campaign.updateMany({
        where: {id: {in: scheduled.map(c => c.id)}, status: CampaignStatus.SCHEDULED},
        data: {status: CampaignStatus.CANCELLED},
      });

      for (const campaign of scheduled) {
        await QueueService.cancelScheduledCampaign(campaign.id);
      }
    }

    const sending = await prisma.campaign.findMany({
      where: {projectId, status: CampaignStatus.SENDING},
      select: {id: true},
    });

    for (const campaign of sending) {
      await this.closeOutSend(campaign.id);
    }
  }

  /**
   * Emails sent so far in an in-flight campaign, held in Redis.
   *
   * Not a column increment: the send path runs once per recipient at a concurrency
   * derived from the SES quota, and every one of those writes would serialize on
   * the same campaign row. Measured on one row, throughput falls as concurrency
   * rises (~4.8k/s at 10 clients down to ~3.5k/s at 50) while the same load spread
   * over distinct rows scales up, and each write leaves a dead tuple on a table the
   * dashboard reads constantly. Redis INCR has neither problem.
   *
   * `Campaign.sentCount` stays authoritative and is written once, by
   * `reconcileStats` when the send finalizes; this key is only the live delta on
   * top of it and is dropped at that point.
   */
  private static readonly SENT_PROGRESS_TTL_SECONDS = 7 * 24 * 60 * 60;

  /**
   * Add one to a campaign's live sent progress.
   *
   * Callers must only invoke this when they are the ones that stamped
   * `Email.sentAt`, so a retried job that finds the email already sent does not
   * count it twice.
   *
   * Never allowed to fail the send that triggered it: the message is already away
   * by the time this runs, and throwing here would retry the job and send it again.
   * A lost increment is corrected by `reconcileStats` at finalization.
   */
  public static async countCampaignSent(campaignId: string): Promise<void> {
    try {
      const key = Keys.Campaign.sentProgress(campaignId);
      await redis.multi().incr(key).expire(key, this.SENT_PROGRESS_TTL_SECONDS).exec();
    } catch (error) {
      signale.warn(`[CAMPAIGN] Failed to record sent progress for campaign ${campaignId}:`, error);
    }
  }

  /**
   * Read the live sent progress for an in-flight campaign.
   *
   * Returns 0 when Redis is unavailable rather than throwing: a missing progress
   * number should render the campaign as "nothing sent yet", not fail the stats
   * endpoint outright.
   */
  private static async readSentProgress(campaignId: string): Promise<number> {
    try {
      const value = await redis.get(Keys.Campaign.sentProgress(campaignId));
      return value ? Number.parseInt(value, 10) || 0 : 0;
    } catch (error) {
      signale.warn(`[CAMPAIGN] Failed to read sent progress for campaign ${campaignId}:`, error);
      return 0;
    }
  }

  /**
   * Note that a campaign's counters are behind its email rows.
   *
   * Called from the SES event webhook, which runs once per recipient per event --
   * the same shape of load as the send path, and the reason `sentCount` is not a
   * column increment either. A campaign row updated on every delivery would
   * serialize thousands of writes on one row and leave a dead tuple behind each,
   * on the table the dashboard reads constantly. SADD costs nothing and moves the
   * arithmetic to a sweep that pays for it once per interval instead.
   *
   * Never allowed to fail the webhook: the event has already been applied to the
   * email row by the time this runs, and throwing here would return a 5xx that has
   * SES redeliver an event that was in fact recorded. A lost mark means the
   * counters stay behind until the next event on that campaign, which is a stale
   * number rather than a wrong one.
   */
  public static async markStatsDirty(campaignId: string): Promise<void> {
    try {
      await redis.sadd(Keys.Campaign.statsDirty(), campaignId);
    } catch (error) {
      signale.warn(`[CAMPAIGN] Failed to mark stats dirty for campaign ${campaignId}:`, error);
    }
  }

  /**
   * Take up to `limit` campaigns off the dirty set and reconcile each one.
   *
   * SPOP removes the ids before the recount runs, so a campaign that draws another
   * event mid-sweep is re-added and picked up next time rather than being missed.
   * The reverse -- a crash between the pop and the update -- leaves that campaign
   * stale until its next event, which is the same failure the finalization
   * reconcile already tolerates.
   *
   * Returns the number of campaigns reconciled so the caller can log a sweep that
   * found nothing differently from one that drained a backlog.
   */
  public static async sweepDirtyStats(limit: number): Promise<number> {
    let campaignIds: string[];

    try {
      campaignIds = await redis.spop(Keys.Campaign.statsDirty(), limit);
    } catch (error) {
      signale.warn('[CAMPAIGN] Failed to read the dirty stats set:', error);
      return 0;
    }

    let reconciled = 0;

    for (const campaignId of campaignIds) {
      try {
        await this.reconcileStats(campaignId);
        reconciled += 1;
      } catch (error) {
        // One campaign that cannot be counted -- deleted mid-sweep, or a statement
        // timeout on a very large one -- must not strand the rest of the batch.
        signale.error(`[CAMPAIGN] Failed to reconcile stats for campaign ${campaignId}:`, error);
      }
    }

    return reconciled;
  }

  /**
   * Recompute a campaign's counters from the emails that carry them.
   *
   * This is the only path that writes them. It runs at finalization and then from
   * the dirty-set sweep as events arrive -- never on read, which would make the
   * stats endpoint slow.
   *
   * One grouped pass over the campaign's emails, so the cost is O(campaign size)
   * and paid once. `unsubscribedCount` is deliberately absent: it is written together
   * with `Email.unsubscribedAt`, in one transaction, by
   * ContactService.recordCampaignUnsubscribe, so it is already exact, and recounting it
   * here would also count rows the backfill stamped for opt-outs older than that write.
   *
   * `foldSentProgress` folds `sentCount` in as well and drops the Redis delta that
   * tracked it. Only the finalization caller may ask for that: while the send is
   * still running, the count of rows read here and the delta are moving
   * independently, so writing the total and deleting the key would drop every send
   * that landed in between and walk the progress number backwards. Between sends
   * the two agree, and the send path is the authority on `sentCount` regardless.
   */
  public static async reconcileStats(campaignId: string, {foldSentProgress = false} = {}): Promise<void> {
    const [totals] = await prisma.$queryRaw<
      {
        sent: bigint;
        delivered: bigint;
        opened: bigint;
        clicked: bigint;
        bounced: bigint;
        complained: bigint;
      }[]
    >`
      SELECT
        COUNT(*) FILTER (WHERE "sentAt" IS NOT NULL) AS sent,
        COUNT(*) FILTER (WHERE "deliveredAt" IS NOT NULL) AS delivered,
        COUNT(*) FILTER (WHERE "openedAt" IS NOT NULL) AS opened,
        COUNT(*) FILTER (WHERE "clickedAt" IS NOT NULL) AS clicked,
        COUNT(*) FILTER (WHERE "bouncedAt" IS NOT NULL) AS bounced,
        COUNT(*) FILTER (WHERE "complainedAt" IS NOT NULL) AS complained
      FROM "emails"
      WHERE "campaignId" = ${campaignId}::text
    `;

    if (!totals) {
      return;
    }

    // updateMany, not update: a campaign deleted while its events were still arriving stays in
    // the dirty set, and `update` would throw P2025 for a row that is legitimately gone. This
    // no-ops on a missing campaign instead of turning a normal race into a logged error.
    await prisma.campaign.updateMany({
      where: {id: campaignId},
      data: {
        ...(foldSentProgress ? {sentCount: Number(totals.sent)} : {}),
        deliveredCount: Number(totals.delivered),
        openedCount: Number(totals.opened),
        clickedCount: Number(totals.clicked),
        bouncedCount: Number(totals.bounced),
        complainedCount: Number(totals.complained),
      },
    });

    if (!foldSentProgress) {
      return;
    }

    // The column now carries the full total, so the live delta must go or it would
    // be counted a second time on top of it.
    try {
      await redis.del(Keys.Campaign.sentProgress(campaignId));
    } catch (error) {
      signale.warn(`[CAMPAIGN] Failed to clear sent progress for campaign ${campaignId}:`, error);
    }
  }

  /**
   * Finalize a SENDING campaign if every email has reached a terminal state.
   * Terminal = sentAt is set OR status is FAILED. Counting FAILED as terminal
   * unsticks campaigns where some emails couldn't be delivered (e.g. the project
   * was disabled mid-send), so the campaign moves to SENT with a partial sentCount.
   */
  public static async finalizeIfDone(campaignId: string): Promise<void> {
    const campaign = await prisma.campaign.findUnique({
      where: {id: campaignId},
      select: {
        id: true,
        name: true,
        status: true,
        totalRecipients: true,
        projectId: true,
        project: {select: {name: true}},
      },
    });

    if (!campaign || campaign.status !== CampaignStatus.SENDING) {
      return;
    }

    // Cheap completion probe: an unprocessed campaign email is always PENDING or
    // SENDING (any other status either has sentAt set or is FAILED, both terminal),
    // so a single index-only LIMIT 1 lookup tells us whether the campaign is done.
    // This runs on every sent email, so it must stay O(log N) — the full counts
    // below only run once the campaign has actually finished. See the (campaignId,
    // status) index on Email.
    const stillPending = await prisma.email.findFirst({
      where: {campaignId, status: {in: [EmailStatus.PENDING, EmailStatus.SENDING]}},
      select: {id: true},
    });

    if (stillPending) {
      return;
    }

    const [processedCount, sentCount] = await Promise.all([
      prisma.email.count({
        where: {
          campaignId,
          OR: [{sentAt: {not: null}}, {status: EmailStatus.FAILED}],
        },
      }),
      prisma.email.count({where: {campaignId, sentAt: {not: null}}}),
    ]);

    if (campaign.totalRecipients > 0 && processedCount < campaign.totalRecipients) {
      return;
    }

    await prisma.campaign.update({
      where: {id: campaignId},
      data: {status: CampaignStatus.SENT, sentCount},
    });

    // Fold every counter back to what the emails actually say, now that the send is
    // over, and settle `sentCount` against the live Redis delta. Events that arrive
    // after this point -- which is most opens and clicks -- are picked up by the
    // dirty-set sweep instead.
    await this.reconcileStats(campaignId, {foldSentProgress: true});

    signale.success(
      `[CAMPAIGN] Campaign ${campaign.name} finalized: ${sentCount}/${campaign.totalRecipients} emails sent`,
    );

    await NtfyService.notifyCampaignSendCompleted(campaign.name, campaign.project.name, campaign.projectId, sentCount);
  }

  /**
   * Statuses an email can hold once it is beyond recall.
   *
   * SENDING counts: the worker is past its guard and inside the SES call. Everything
   * from SENT onwards is self-evident. PENDING and FAILED are the only two that mean
   * nothing left -- with one exception, handled in `hasDepartedEmail`.
   */
  private static readonly DEPARTED_EMAIL_STATUSES = [
    EmailStatus.SENDING,
    EmailStatus.SENT,
    EmailStatus.DELIVERED,
    EmailStatus.RECEIVED,
    EmailStatus.OPENED,
    EmailStatus.CLICKED,
    EmailStatus.BOUNCED,
    EmailStatus.COMPLAINED,
  ];

  /**
   * Has any of this campaign's mail actually reached SES?
   *
   * Deliberately a `findFirst` and not a count: on a million-recipient campaign the
   * answer is usually "no", and a count would read every row to say so. Both branches
   * are probes against the (campaignId, status) index, so the query costs the same
   * whether the campaign has a thousand rows or a million.
   *
   * The second branch is the exception to the status test. The send path's catch
   * marks an email FAILED without clearing `sentAt`, so an email that SES accepted
   * before a later step threw is FAILED *and* sent. Testing status alone would read
   * that as never-sent and delete the only record of a message a recipient received.
   */
  private static async hasDepartedEmail(campaignId: string): Promise<boolean> {
    const departed = await prisma.email.findFirst({
      where: {
        campaignId,
        OR: [
          {status: {in: this.DEPARTED_EMAIL_STATUSES}},
          {status: EmailStatus.FAILED, sentAt: {not: null}},
        ],
      },
      select: {id: true},
    });

    return departed !== null;
  }

  /**
   * Cancel a campaign.
   *
   * The outcome depends on whether anything actually reached a recipient:
   *
   * - Nothing sent yet -> the campaign returns to DRAFT and is editable again.
   * - At least one email away -> CANCELLED, which is terminal. Part of the audience
   *   has the mail and no edit can unsend it, so the record stays frozen as proof of
   *   what those recipients received.
   *
   * Note that `Email` rows are a poor proxy for "sent": `processBatch` creates them
   * PENDING well before the worker hands anything to SES.
   *
   * Ordering matters. The status flip to CANCELLED happens first, before anything is
   * counted, because it is what closes the door: `processBatch` stops the batch chain
   * on it and the email worker skips every job it already queued. Counting first
   * would race the workers and could hand back an editable draft while messages were
   * still going out.
   *
   * Returns the campaign plus whether a revert is still in flight. A campaign that
   * never got as far as creating rows -- a schedule cancelled before its time, which
   * is the common case -- is reverted here and comes back as a DRAFT. One stopped
   * mid-send owns up to a row per recipient, far too many to delete in a request, so
   * it comes back CANCELLED with `revertPending` set and is promoted by the cleanup
   * worker. Re-running cancel on a campaign already CANCELLED is the repair path for
   * a cleanup that died: it re-queues the job rather than erroring.
   */
  public static async cancel(
    projectId: string,
    campaignId: string,
  ): Promise<{campaign: Campaign; revertPending: boolean}> {
    const campaign = await this.get(projectId, campaignId);

    const isRepair = campaign.status === CampaignStatus.CANCELLED;

    if (
      campaign.status !== CampaignStatus.SCHEDULED &&
      campaign.status !== CampaignStatus.SENDING &&
      !isRepair
    ) {
      throw new HttpException(400, 'Can only cancel scheduled or sending campaigns');
    }

    if (campaign.status === CampaignStatus.SCHEDULED) {
      await QueueService.cancelScheduledCampaign(campaignId);
    }

    // Stop the send first -- see the ordering note above. Already CANCELLED on the
    // repair path, but the write is idempotent and keeps the timestamp fresh.
    const cancelledCampaign = await prisma.campaign.update({
      where: {id: campaignId},
      data: {
        status: CampaignStatus.CANCELLED,
      },
      include: {
        project: {
          select: {name: true},
        },
      },
    });

    // Now that no further email can be dispatched, the answer is stable.
    if (await this.hasDepartedEmail(campaignId)) {
      if (!isRepair) {
        await NtfyService.notifyCampaignCancelled(cancelledCampaign.name, cancelledCampaign.project.name, projectId);
      }

      return {campaign: cancelledCampaign, revertPending: false};
    }

    // Nothing left. If the campaign never created any rows there is nothing to clean
    // up and it can go straight back to draft, which is the path a cancelled schedule
    // takes.
    const anyEmail = await prisma.email.findFirst({where: {campaignId}, select: {id: true}});

    if (!anyEmail) {
      return {campaign: await this.finishRevertToDraft(projectId, campaignId), revertPending: false};
    }

    await QueueService.queueCampaignCancelCleanup(campaignId, projectId, new Date());

    return {campaign: cancelledCampaign, revertPending: true};
  }

  /**
   * Finish the revert once a cleanup job has cleared the unsent rows.
   *
   * Re-checks rather than trusting the decision `cancel` made: the cleanup runs for as
   * long as the deletion takes, and a worker that was inside its SES call when the
   * campaign was cancelled can stamp an email in that window. If one did, the
   * campaign stays CANCELLED and keeps the rows that prove it.
   *
   * Returns the status the campaign ended on, for the worker to log.
   */
  public static async completeCancelRevert(projectId: string, campaignId: string): Promise<CampaignStatus> {
    const campaign = await prisma.campaign.findUnique({
      where: {id: campaignId},
      select: {status: true},
    });

    if (!campaign) {
      // Deleted while the cleanup drained. Nothing to promote, and nothing wrong.
      return CampaignStatus.CANCELLED;
    }

    if (campaign.status !== CampaignStatus.CANCELLED) {
      // Already promoted by an earlier attempt of this job, or moved on by hand.
      return campaign.status;
    }

    if (await this.hasDepartedEmail(campaignId)) {
      signale.warn(
        `[CAMPAIGN] Campaign ${campaignId} sent an email while its cancellation was being cleaned up, staying cancelled`,
      );
      return CampaignStatus.CANCELLED;
    }

    await this.finishRevertToDraft(projectId, campaignId);

    return CampaignStatus.DRAFT;
  }

  /**
   * Put a cancelled campaign back to how a draft looks.
   *
   * Not merely a relabel: `startSending` stamps `sentAt` on the campaign before the
   * first batch runs, and a stale `scheduledFor` would have it render as due in the
   * past. The counters go back to zero because the emails they described are gone.
   *
   * `totalRecipients` is deliberately left alone -- it is the audience estimate the
   * editor shows, and `send` recomputes it before the next send anyway.
   */
  private static async finishRevertToDraft(
    projectId: string,
    campaignId: string,
  ): Promise<Campaign & {project: {name: string}}> {
    const draftCampaign = await prisma.campaign.update({
      where: {id: campaignId},
      data: {
        status: CampaignStatus.DRAFT,
        sentAt: null,
        scheduledFor: null,
        sentCount: 0,
        deliveredCount: 0,
        openedCount: 0,
        clickedCount: 0,
        bouncedCount: 0,
        complainedCount: 0,
        unsubscribedCount: 0,
      },
      include: {
        project: {
          select: {name: true},
        },
      },
    });

    // Redis holds the live send progress and a dirty-stats flag for in-flight
    // campaigns. Neither describes a draft, and a stale progress key would be folded
    // into `sentCount` by the next `reconcileStats`. Never allowed to fail the
    // revert: the campaign is already a draft by this point, and both keys are
    // self-correcting (the progress key expires, the dirty flag reconciles a campaign
    // whose counters are all zero to zero).
    try {
      await redis.del(Keys.Campaign.sentProgress(campaignId));
      await redis.srem(Keys.Campaign.statsDirty(), campaignId);
    } catch (error) {
      signale.warn(`[CAMPAIGN] Failed to clear send progress for reverted campaign ${campaignId}:`, error);
    }

    // Any deleted rows no longer count toward this month's quota, which is a count of
    // Email rows rather than a running total -- so the cache is invalidated and
    // recomputed rather than adjusted.
    await BillingLimitService.invalidateCache(projectId);

    signale.info(`[CAMPAIGN] Campaign ${campaignId} cancelled before any email was sent, returned to draft`);

    return draftCampaign;
  }

  /**
   * Get campaign statistics.
   *
   * Reads the counters off the campaign row rather than recomputing them.
   * `sentCount` is maintained by the send paths and `unsubscribedCount` by
   * ContactService.unsubscribe; delivered/opened/clicked/bounced/complained are
   * written by `reconcileStats`, which runs when the send finalizes and then
   * whenever the sweep finds the campaign in the dirty set -- so they trail an
   * event by up to the sweep interval. Recomputing here instead would re-derive
   * numbers that are already correct, at a cost that grows with the campaign --
   * and, in the case of unsubscribes, with the size of the whole events table,
   * since no index serves a predicate on Event.name alone. This endpoint is polled
   * every 15s while a campaign is sending, so it has to stay a single indexed row
   * lookup.
   *
   * The row is authoritative: a zero here is reported as a zero no matter what the
   * emails say.
   *
   * `this.get` has already fetched the row, so the stats cost no further queries.
   */
  public static async getStats(projectId: string, campaignId: string): Promise<CampaignStats> {
    const campaign = await this.get(projectId, campaignId);

    const {
      totalRecipients,
      deliveredCount,
      openedCount,
      clickedCount,
      bouncedCount,
      complainedCount,
      unsubscribedCount,
    } = campaign;

    // `sentCount` is only written to the row when the send finalizes, so while a
    // campaign is in flight the progress lives in Redis. One GET, and only for a
    // campaign that is actually sending.
    const sentCount =
      campaign.status === CampaignStatus.SENDING
        ? campaign.sentCount + (await this.readSentProgress(campaignId))
        : campaign.sentCount;

    return {
      totalRecipients,
      sentCount,
      deliveredCount,
      openedCount,
      clickedCount,
      bouncedCount,
      complainedCount,
      unsubscribedCount,
      openRate: sentCount > 0 ? (openedCount / sentCount) * 100 : 0,
      clickRate: sentCount > 0 ? (clickedCount / sentCount) * 100 : 0,
      bounceRate: sentCount > 0 ? (bouncedCount / sentCount) * 100 : 0,
      deliveryRate: sentCount > 0 ? (deliveredCount / sentCount) * 100 : 0,
      // Every rate on this object divides by sentCount, which is what the API
      // documents. Complaints in particular must match that convention: the
      // project-level complaint rate SES enforcement watches is also measured
      // against emails sent, and two rates for the same thing that disagree are
      // worse than either.
      complaintRate: sentCount > 0 ? (complainedCount / sentCount) * 100 : 0,
      unsubscribeRate: sentCount > 0 ? (unsubscribedCount / sentCount) * 100 : 0,
    };
  }

  /**
   * List the recipients behind one of a campaign's figures: those it lost to a bounce, a
   * spam complaint or an opt-out, those who opened or clicked it, and those who did not.
   *
   * Opens and clicks select on `openedAt` / `clickedAt IS NOT NULL`, the same predicate
   * `reconcileStats` counts with, so each list agrees with its figure. Each is served by a
   * partial index (background-index-builder.ts) that carries the sort, like opt-outs below.
   *
   * `unopened`, `all` and `delivered` have no event time worth ordering by, and on a
   * typical campaign each is most of the rows, so they must not sort. See listByContact.
   *
   * Bounces and complaints select on `status`, which is served by the (campaignId, status) index, so
   * finding a campaign's few thousand bounces never reads its million sent rows. That is
   * only correct because `nextStatus` in the SES webhook makes BOUNCED and COMPLAINED
   * terminal: SNS does not sequence its events, so an Open usually arrives after a
   * complaint and would otherwise overwrite the status. Weakening that guard silently
   * under-reports this list, so it is covered by its own test.
   *
   * Opt-outs have no status of their own -- an unsubscribed email is still DELIVERED or
   * OPENED -- so they select on `unsubscribedAt IS NOT NULL` instead, served by the partial
   * index `emails_campaignId_unsubscribedAt_idx` (background-index-builder.ts). That index
   * carries the sort too, so an unsubscribe page is an ordered walk with no sort at all.
   *
   * For bounces and complaints, the sort is on the timestamp, which the index does not carry, so each page sorts the
   * campaign's matching rows. That cost scales with how many recipients a campaign lost,
   * not with how many it was sent to -- thousands, not millions -- and paging is keyset so
   * the sorted set shrinks as the reader goes deeper.
   *
   * No COUNT(*): the total already lives on the campaign row, written by `reconcileStats`.
   * Recounting here would be the expensive half of the request and could only ever agree
   * with the number already on the row.
   */
  public static async listRecipients(
    projectId: string,
    campaignId: string,
    type: CampaignRecipientType,
    {limit = 50, cursor}: {limit?: number; cursor?: string} = {},
  ): Promise<CursorPaginatedResponse<CampaignRecipient>> {
    // Scopes the campaign to the caller's project and 404s otherwise, so the raw query
    // below can key on campaignId alone.
    const campaign = await this.get(projectId, campaignId);

    if (type === 'unopened' || type === 'all' || type === 'delivered') {
      return this.listByContact(campaignId, type, {limit, cursor, deliveredCount: campaign.deliveredCount});
    }

    const {column, filter, total} = {
      bounced: {
        column: Prisma.raw('"bouncedAt"'),
        filter: Prisma.sql`e."status" = ${EmailStatus.BOUNCED}::"EmailStatus"`,
        total: campaign.bouncedCount,
      },
      complained: {
        column: Prisma.raw('"complainedAt"'),
        filter: Prisma.sql`e."status" = ${EmailStatus.COMPLAINED}::"EmailStatus"`,
        total: campaign.complainedCount,
      },
      unsubscribed: {
        column: Prisma.raw('"unsubscribedAt"'),
        // Must stay character-for-character the partial index's predicate, or the planner
        // will not use it.
        filter: Prisma.sql`e."unsubscribedAt" IS NOT NULL`,
        total: campaign.unsubscribedCount,
      },
      opened: {
        column: Prisma.raw('"openedAt"'),
        // Must stay character-for-character the partial index's predicate.
        filter: Prisma.sql`e."openedAt" IS NOT NULL`,
        total: campaign.openedCount,
      },
      clicked: {
        column: Prisma.raw('"clickedAt"'),
        // Must stay character-for-character the partial index's predicate.
        filter: Prisma.sql`e."clickedAt" IS NOT NULL`,
        total: campaign.clickedCount,
      },
    }[type];

    const decoded = this.decodeRecipientCursor(cursor);

    // One row over the page size: the presence of the extra row is what `hasMore` reports,
    // which costs one index entry instead of a second count query.
    const rows = await prisma.$queryRaw<(RecipientRow & {occurredAt: Date})[]>`
      SELECT ${RECIPIENT_COLUMNS}, e.${column} AS "occurredAt"
      FROM "emails" e
      JOIN "contacts" c ON c."id" = e."contactId"
      WHERE e."campaignId" = ${campaignId}::text
        AND ${filter}
        ${
          decoded
            ? Prisma.sql`AND (e.${column}, e."id") < (${decoded.occurredAt}::timestamptz, ${decoded.id}::text)`
            : Prisma.empty
        }
      ORDER BY e.${column} DESC, e."id" DESC
      LIMIT ${limit + 1}
    `;

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];

    return {
      data: page.map(row => toRecipient(row, row.occurredAt)),
      cursor: hasMore && last ? this.encodeRecipientCursor(last.occurredAt, last.id) : undefined,
      hasMore,
      total,
    };
  }

  /**
   * The lists with no event time to order by: everyone (`all`), everyone SES confirmed
   * delivery to (`delivered`), and everyone reached who neither opened nor clicked
   * (`unopened`). On a typical campaign each of these is most of the rows, so sorting them
   * for every page is not an option.
   *
   * Instead the page is an ordered walk of `emails_campaignId_contactId_key` --
   * (campaignId, contactId), one row per contact -- that skips non-matching rows as it
   * goes. With most rows matching, a page reads little more than its own length. No new
   * index, so nothing to build or maintain. The price is an order that means nothing to a
   * reader; the timestamp-ordered lists are there for "most recent first".
   *
   * "Reached and nothing since" is exactly `status IN (SENT, DELIVERED)`: `nextStatus` only
   * moves an email forwards, so an open, click, bounce or complaint takes it out of those
   * two for good. An email clicked with images blocked has no `openedAt` but is CLICKED,
   * so it is rightly left out. Opt-outs stay in when nothing else happened -- they did not
   * open it -- and have their own list besides.
   *
   * `delivered` selects on `deliveredAt IS NOT NULL`, the predicate `reconcileStats` counts
   * with, so it carries `deliveredCount` as its total. `all` and `unopened` have no counter,
   * and computing one is a count over the campaign on every first page, which is what the
   * counters exist to avoid, so they have no total.
   */
  private static async listByContact(
    campaignId: string,
    type: 'all' | 'delivered' | 'unopened',
    {limit, cursor, deliveredCount}: {limit: number; cursor?: string; deliveredCount: number},
  ): Promise<CursorPaginatedResponse<CampaignRecipient>> {
    const decoded = this.decodeContactCursor(cursor);

    const filter = {
      all: Prisma.empty,
      delivered: Prisma.sql`AND e."deliveredAt" IS NOT NULL`,
      unopened: Prisma.sql`AND e."status" IN (${EmailStatus.SENT}::"EmailStatus", ${EmailStatus.DELIVERED}::"EmailStatus")`,
    }[type];

    const rows = await prisma.$queryRaw<(RecipientRow & {createdAt: Date})[]>`
      SELECT ${RECIPIENT_COLUMNS}, e."createdAt"
      FROM "emails" e
      JOIN "contacts" c ON c."id" = e."contactId"
      WHERE e."campaignId" = ${campaignId}::text
        ${filter}
        ${
          decoded
            ? Prisma.sql`AND (e."contactId", e."id") < (${decoded.contactId}::text, ${decoded.id}::text)`
            : Prisma.empty
        }
      ORDER BY e."contactId" DESC, e."id" DESC
      LIMIT ${limit + 1}
    `;

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];

    return {
      // An email that never left (still pending, or failed) has no sentAt; when it was
      // created is the closest honest answer to "when".
      data: page.map(row => toRecipient(row, row.sentAt ?? row.createdAt)),
      cursor: hasMore && last ? this.encodeContactCursor(last.contactId, last.id) : undefined,
      hasMore,
      ...(type === 'delivered' ? {total: deliveredCount} : {}),
    };
  }

  /**
   * The keyset a contact-ordered page (listByContact) resumes from. Prefixed so a cursor from one of the
   * timestamp-ordered lists is never mistaken for one of these, and vice versa: either
   * mix-up decodes to undefined and returns the first page.
   */
  private static encodeContactCursor(contactId: string, id: string): string {
    return Buffer.from(`contact|${contactId}|${id}`).toString('base64url');
  }

  private static decodeContactCursor(cursor?: string): {contactId: string; id: string} | undefined {
    if (!cursor) {
      return undefined;
    }

    const [prefix, contactId, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');

    return prefix === 'contact' && contactId && id ? {contactId, id} : undefined;
  }

  /**
   * The keyset a recipient page resumes from, as one opaque string.
   *
   * Both halves are needed: timestamps collide freely here, because a bounce storm
   * stamps thousands of rows within the same millisecond, and a cursor on the timestamp
   * alone would either skip or repeat every row it collided with.
   */
  private static encodeRecipientCursor(occurredAt: Date, id: string): string {
    return Buffer.from(`${occurredAt.toISOString()}|${id}`).toString('base64url');
  }

  /**
   * Returns undefined for anything that is not a cursor this service issued. A caller
   * that hand-edits one gets the first page, not an error: a malformed cursor is not
   * worth a 400 on a read that has an obvious correct answer.
   */
  private static decodeRecipientCursor(cursor?: string): {occurredAt: Date; id: string} | undefined {
    if (!cursor) {
      return undefined;
    }

    const [timestamp, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');

    if (!timestamp || !id) {
      return undefined;
    }

    const occurredAt = new Date(timestamp);

    return Number.isNaN(occurredAt.getTime()) ? undefined : {occurredAt, id};
  }

  public static async sendTest(
    projectId: string,
    campaignId: string,
    testEmail: string,
    domainRestriction?: ApiKeyDomainRestriction | null,
  ): Promise<void> {
    const campaign = await this.get(projectId, campaignId);

    // Validate that the test email belongs to a project member
    const membership = await prisma.membership.findFirst({
      where: {
        projectId,
        user: {
          email: testEmail,
        },
      },
      include: {
        user: true,
      },
    });

    if (!membership) {
      throw new HttpException(403, 'Test emails can only be sent to project members');
    }

    await DomainService.verifyEmailDomain(campaign.from, projectId, domainRestriction);

    const project = await prisma.project.findUnique({
      where: {id: projectId},
    });

    if (!project) {
      throw new HttpException(404, 'Project not found');
    }

    // Mirror the production classification so the test send carries the same
    // headers real recipients would get. Test emails use the raw body without the
    // unsubscribe footer, so there is no unsubscribe URL to advertise. A
    // transactional campaign resolves to a TRANSACTIONAL source upstream, so map it
    // here too.
    const emailClass = classifyEmail({
      sourceType:
        campaign.type === TemplateType.TRANSACTIONAL ? EmailSourceType.TRANSACTIONAL : EmailSourceType.CAMPAIGN,
      campaignType: campaign.type,
    });

    // No variable replacement for test emails
    await sendRawEmail({
      from: {
        name: campaign.fromName || project.name || 'Plunk',
        email: campaign.from,
      },
      to: {email: testEmail},
      subject: `[TEST] ${campaign.subject}`,
      html: campaign.body,
      reply: campaign.replyTo || undefined,
      headers: buildEmailHeaders({
        emailClass,
        isCampaign: true,
        customHeaders: {'X-Plunk-Test': 'true'},
      }),
      tracking: false, // Disable tracking for test emails
    });
  }

  private static async getRecipientCount(projectId: string, campaign: Campaign): Promise<number> {
    const where = await this.buildRecipientWhereAsync(projectId, campaign);
    return prisma.contact.count({where});
  }

  private static async getRecipientsCursor(
    projectId: string,
    campaign: Campaign,
    limit: number,
    cursor?: string,
  ): Promise<{contacts: Contact[]; nextCursor?: string; hasMore: boolean}> {
    const where = await this.buildRecipientWhereAsync(projectId, campaign);

    // Fetch one extra to determine if there are more results
    const contacts = await prisma.contact.findMany({
      where,
      take: limit + 1,
      skip: cursor ? 1 : 0,
      cursor: cursor ? {id: cursor} : undefined,
      orderBy: {id: 'asc'}, // Use ID for consistent cursor ordering
    });

    const hasMore = contacts.length > limit;
    const results = hasMore ? contacts.slice(0, -1) : contacts;
    const nextCursor = hasMore ? results[results.length - 1]?.id : undefined;

    return {
      contacts: results,
      nextCursor,
      hasMore,
    };
  }

  /**
   * The campaign's audience. The audience filter is ANDed with the subscription rule rather
   * than merged into it, so a filter on `subscribed` cannot widen a marketing send.
   */
  private static async buildRecipientWhereAsync(
    projectId: string,
    campaign: Campaign,
  ): Promise<Prisma.ContactWhereInput> {
    const baseWhere: Prisma.ContactWhereInput = {
      projectId,
      // Transactional campaigns send to all contacts regardless of subscription status
      ...(campaign.type !== TemplateType.TRANSACTIONAL && {subscribed: true}),
    };

    switch (campaign.audienceType) {
      case CampaignAudienceType.ALL:
        return baseWhere;

      case CampaignAudienceType.SEGMENT: {
        if (!campaign.segmentId) {
          throw new HttpException(400, 'Segment ID is required for SEGMENT audience type');
        }

        const segment = await prisma.segment.findFirst({where: {id: campaign.segmentId, projectId}});
        if (!segment) {
          throw new HttpException(404, 'Segment not found');
        }

        // A static segment is its member list. A dynamic one is its condition, evaluated now: a
        // tracked segment's member table is only refreshed every few minutes, so a send right
        // after the segment was created or edited would go to a stale audience.
        const segmentWhere: Prisma.ContactWhereInput =
          segment.type === 'STATIC'
            ? {segmentMemberships: {some: {segmentId: segment.id, exitedAt: null}}}
            : await SegmentService.buildConditionClause(projectId, fromPrismaJson<FilterCondition>(segment.condition));

        return {AND: [baseWhere, segmentWhere]};
      }

      case CampaignAudienceType.FILTERED: {
        const condition = fromPrismaJson<FilterCondition>(campaign.audienceCondition);
        if (!condition) {
          throw new HttpException(400, 'Audience condition is required for FILTERED audience type');
        }

        return {AND: [baseWhere, await SegmentService.buildConditionClause(projectId, condition)]};
      }

      default:
        throw new HttpException(400, 'Invalid audience type');
    }
  }
}
