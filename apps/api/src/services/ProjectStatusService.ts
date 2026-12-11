import {EmailStatus, type ProjectDisabledReason} from '@plunk/db';
import signale from 'signale';

import {prisma} from '../database/prisma.js';

import {CampaignService} from './CampaignService.js';
import {ProjectService} from './ProjectService.js';
import {ThrottleService} from './ThrottleService.js';
import {WorkflowService} from './WorkflowService.js';

/** Reasons that mark a project's sender as abusive. Its card is refused on other projects. */
export const ABUSE_REASONS: ProjectDisabledReason[] = ['EMAIL_REPUTATION', 'PHISHING_DETECTED', 'MANUAL'];

/** Reasons the card verification flow sets, and the only ones it may lift. */
export const CARD_VERIFICATION_REASONS: ProjectDisabledReason[] = [
  'CARD_VERIFICATION_FAILED',
  'CARD_VERIFICATION_REQUIRED',
];

/**
 * How strongly each reason holds a project. A pause never replaces a reason that holds at
 * least as strongly: a failed renewal must not relabel a project disabled for abuse, or paying
 * the invoice would re-enable it. Card verification may swap between its own two reasons.
 */
const STRENGTH: Record<ProjectDisabledReason, number> = {
  CARD_VERIFICATION_REQUIRED: 1,
  CARD_VERIFICATION_FAILED: 1,
  PAYMENT_FAILED: 2,
  EMAIL_REPUTATION: 3,
  PHISHING_DETECTED: 3,
  MANUAL: 3,
};

/**
 * Abuse is a hard stop: everything the project had planned is cancelled, and re-enabling it
 * never resumes any of it. A billing pause only holds sending; scheduled work that comes due
 * while paused is stopped when it fires, and anything due after the customer pays still runs.
 */
const HALTS_PLANNED_WORK: Record<ProjectDisabledReason, boolean> = {
  CARD_VERIFICATION_REQUIRED: false,
  CARD_VERIFICATION_FAILED: false,
  PAYMENT_FAILED: false,
  EMAIL_REPUTATION: true,
  PHISHING_DETECTED: true,
  MANUAL: true,
};

const ALL_REASONS = Object.keys(STRENGTH) as ProjectDisabledReason[];

function replaceableBy(reason: ProjectDisabledReason): ProjectDisabledReason[] {
  return ALL_REASONS.filter(
    current =>
      current !== reason &&
      (STRENGTH[current] < STRENGTH[reason] ||
        (CARD_VERIFICATION_REASONS.includes(current) && CARD_VERIFICATION_REASONS.includes(reason))),
  );
}

/**
 * - `paused`: this call disabled the project (or replaced a weaker reason)
 * - `already`: the project was already disabled for this same reason
 * - `outranked`: the project is disabled for a reason this one may not replace
 */
export type PauseResult = 'paused' | 'already' | 'outranked';

/** The single owner of a project's disabled state. */
export class ProjectStatusService {
  public static async pause(projectId: string, reason: ProjectDisabledReason): Promise<PauseResult> {
    // Conditional, so two concurrent pauses (two bounces landing at once) cannot both act
    const {count} = await prisma.project.updateMany({
      where: {
        id: projectId,
        OR: [{disabled: false}, {disabledReason: {in: replaceableBy(reason)}}],
      },
      data: {disabled: true, disabledReason: reason},
    });

    if (count === 0) {
      const current = await prisma.project.findUnique({where: {id: projectId}, select: {disabledReason: true}});
      return current?.disabledReason === reason ? 'already' : 'outranked';
    }

    await ProjectService.invalidate(projectId);

    if (HALTS_PLANNED_WORK[reason]) {
      try {
        await this.haltPlannedWork(projectId);
      } catch (error) {
        signale.error(`[PROJECT-STATUS] Failed to halt the planned work of project ${projectId}:`, error);
      }
    }

    return 'paused';
  }

  /** Re-enable a project, but only if it is disabled for one of the given reasons. */
  public static async resume(projectId: string, liftable: ProjectDisabledReason[]): Promise<boolean> {
    const {count} = await prisma.project.updateMany({
      where: {id: projectId, disabled: true, disabledReason: {in: liftable}},
      data: {disabled: false, disabledReason: null},
    });

    if (count > 0) {
      await ProjectService.invalidate(projectId);
    }

    return count > 0;
  }

  /**
   * Cancel everything a project had planned, in the database: jobs still queued for it find
   * their rows cancelled or failed and do nothing when they fire.
   */
  private static async haltPlannedWork(projectId: string): Promise<void> {
    // Scheduled transactional emails (`delivery.at`) are cancelled and release the throttle
    // claims they held
    const scheduledEmails = await prisma.email.findMany({
      where: {projectId, status: EmailStatus.SCHEDULED},
      select: {id: true},
    });

    if (scheduledEmails.length > 0) {
      const ids = scheduledEmails.map(e => e.id);
      await prisma.email.updateMany({
        where: {id: {in: ids}, status: EmailStatus.SCHEDULED},
        data: {status: EmailStatus.CANCELLED, error: 'Project is disabled'},
      });
      await ThrottleService.releaseForEmails(ids);
    }

    await WorkflowService.cancelExecutions({workflow: {projectId}}, 'Project disabled');

    // Emails still waiting to go out fail, so the campaigns waiting on them can close out
    await prisma.email.updateMany({
      where: {projectId, status: EmailStatus.PENDING},
      data: {status: EmailStatus.FAILED, error: 'Project is disabled'},
    });

    await CampaignService.haltForProject(projectId);

    signale.info(`[PROJECT-STATUS] Halted the planned work of project ${projectId}`);
  }
}
