/**
 * Refreshes every active project's segments: tracked segments get their membership computed
 * (which emits entry/exit events), the rest only get their counts updated.
 */

import signale from 'signale';

import {prisma} from '../database/prisma.js';
import {NtfyService} from '../services/NtfyService.js';
import {SegmentService} from '../services/SegmentService.js';

import {defineJob} from './job.js';
import {segmentCountQueue} from './queues.js';

const PROJECT_BATCH_SIZE = 10;

async function processProjectSegments(projectId: string, projectName: string): Promise<void> {
  // Get all segments for this project, separating tracked vs non-tracked
  const segments = await prisma.segment.findMany({
    where: {projectId},
    select: {id: true, name: true, trackMembership: true},
  });

  const trackedSegments = segments.filter(s => s.trackMembership);
  const nonTrackedSegments = segments.filter(s => !s.trackMembership);

  // Process tracked segments with full membership computation (creates events)
  let updatedSegmentCount = 0;
  let totalAdded = 0;
  let totalRemoved = 0;

  if (trackedSegments.length > 0) {
    for (const segment of trackedSegments) {
      try {
        const result = await SegmentService.computeMembership(projectId, segment.id);

        // Track segments with actual changes for bundled notification
        if (result.added > 0 || result.removed > 0) {
          updatedSegmentCount++;
          totalAdded += result.added;
          totalRemoved += result.removed;
        }
      } catch (error) {
        signale.error(`[SEGMENT-COUNT] Failed to compute membership for segment ${segment.id}:`, error);
        // Continue with other segments
      }
    }

    // Send bundled notification if there were any changes
    if (updatedSegmentCount > 0) {
      await NtfyService.notifySegmentMembershipBundled(
        projectName,
        projectId,
        updatedSegmentCount,
        totalAdded,
        totalRemoved,
      );
    }
  }

  // Process non-tracked segments with count-only update (lightweight)
  if (nonTrackedSegments.length > 0) {
    try {
      await SegmentService.refreshAllMemberCounts(projectId);
    } catch (error) {
      signale.error(`[SEGMENT-COUNT] Failed to update counts for non-tracked segments:`, error);
    }
  }
}

async function processAllProjects(): Promise<void> {
  const projects = await prisma.project.findMany({
    where: {disabled: false},
    select: {id: true, name: true},
  });

  signale.info(`[SEGMENT-COUNT] Processing ${projects.length} active projects`);

  for (let i = 0; i < projects.length; i += PROJECT_BATCH_SIZE) {
    const batch = projects.slice(i, i + PROJECT_BATCH_SIZE);

    await Promise.all(
      batch.map(async project => {
        try {
          await processProjectSegments(project.id, project.name);
        } catch (error) {
          signale.error(`[SEGMENT-COUNT] Failed to process project ${project.id}:`, error);
        }
      }),
    );

    // Small delay between project batches to avoid overwhelming the database
    if (i + PROJECT_BATCH_SIZE < projects.length) {
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
}

export const segmentCountJob = defineJob({
  queue: segmentCountQueue,
  process: processAllProjects,
  // One run at a time, at most one a minute: each run walks every project's segments
  settings: {concurrency: 1, limiter: {max: 1, duration: 60000}},
  schedule: '*/5 * * * *',
});
