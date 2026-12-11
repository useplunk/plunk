/**
 * Background Job: Scheduled Email Sweep
 *
 * A scheduled transactional email (`delivery.at`) is a SCHEDULED row plus a delayed job in
 * the email queue, and the job is only the timer: the row is the truth. If the job is lost --
 * Redis restarted without its data, or the enqueue after the insert failed -- nothing would
 * ever send the email. This sweep finds rows still SCHEDULED past their time and queues them
 * again, so a lost job costs minutes instead of a silently unsent email.
 *
 * It also fails emails a crash left SENDING (see `failInterruptedSends`), which would
 * otherwise stay there for good and keep their campaign from finishing.
 *
 * Runs every five minutes. A run with nothing overdue is one query on the partial index
 * `emails_scheduledFor_scheduled_idx`, which only ever holds emails still waiting.
 */

import {EmailStatus} from '@plunk/db';
import signale from 'signale';

import {prisma} from '../database/prisma.js';
import {QueueService} from '../services/QueueService.js';

import {failInterruptedSends} from './email-processor.js';
import {defineJob} from './job.js';
import {scheduledEmailSweepQueue} from './queues.js';

/** How late a scheduled email must be before the sweep steps in; its own job normally fires on time */
const GRACE_MS = 2 * 60 * 1000;
const BATCH_SIZE = 1000;
/** Bounds one run; anything beyond it is picked up five minutes later */
const MAX_PER_RUN = 20000;

/**
 * Queue every scheduled email that is overdue. Re-queueing is safe even when the original
 * job still exists: the email processor only sends an email that is still scheduled and due,
 * and the first job to promote it wins.
 */
export async function requeueOverdueScheduledEmails(): Promise<number> {
  const cutoff = new Date(Date.now() - GRACE_MS);
  let requeued = 0;
  let cursor: string | undefined;

  while (requeued < MAX_PER_RUN) {
    // Requeued rows stay SCHEDULED until the email worker gets to them, so page with a cursor
    // instead of re-reading the head of the due set
    const due = await prisma.email.findMany({
      where: {status: EmailStatus.SCHEDULED, scheduledFor: {lt: cutoff}},
      orderBy: [{scheduledFor: 'asc'}, {id: 'asc'}],
      take: BATCH_SIZE,
      ...(cursor ? {cursor: {id: cursor}, skip: 1} : {}),
      select: {id: true},
    });

    for (const email of due) {
      await QueueService.requeueScheduledEmail(email.id);
    }

    requeued += due.length;

    if (due.length < BATCH_SIZE) {
      break;
    }

    cursor = due[due.length - 1]?.id;
  }

  return requeued;
}

async function processSweep(): Promise<{requeued: number; interrupted: number}> {
  const requeued = await requeueOverdueScheduledEmails();

  if (requeued > 0) {
    signale.warn(`[SCHEDULED-EMAIL-SWEEP] Re-queued ${requeued} overdue scheduled email(s) whose job was missing`);
  }

  const interrupted = await failInterruptedSends();

  if (interrupted > 0) {
    signale.warn(`[SCHEDULED-EMAIL-SWEEP] Failed ${interrupted} email(s) left sending by an interrupted worker`);
  }

  return {requeued, interrupted};
}

export const scheduledEmailSweepJob = defineJob({
  queue: scheduledEmailSweepQueue,
  process: processSweep,
  // One sweep at a time; two would only queue the same emails twice
  settings: {concurrency: 1},
  schedule: '*/5 * * * *',
});
