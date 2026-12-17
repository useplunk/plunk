/**
 * Checks every domain's verification status with AWS SES and tells the project when it changes.
 */

import signale from 'signale';

import {prisma} from '../database/prisma.js';
import {DomainService} from '../services/DomainService.js';
import {getIdentities} from '../services/SESService.js';

import {defineJob} from './job.js';
import {domainVerificationQueue} from './queues.js';

/** SES answers at most 100 identities per lookup. */
const BATCH_SIZE = 99;

async function checkDomainVerifications() {
  signale.info('[DOMAIN-VERIFICATION] Starting domain verification check...');

  // Ordered by id with a cursor: offset paging over an unordered query can skip or repeat domains
  let cursor: string | undefined;
  let checked = 0;

  for (;;) {
    const domains = await prisma.domain.findMany({
      select: {id: true, domain: true, projectId: true, verified: true},
      orderBy: {id: 'asc'},
      take: BATCH_SIZE,
      ...(cursor && {cursor: {id: cursor}, skip: 1}),
    });

    if (domains.length === 0) {
      break;
    }
    cursor = domains[domains.length - 1]!.id;

    const statuses = new Map(
      (await getIdentities(domains.map(d => d.domain))).map(identity => [identity.domain, identity.status]),
    );

    for (const domain of domains) {
      const status = statuses.get(domain.domain);
      // SES has no identity for it (never added, or removed outside Plunk): nothing to compare
      if (status === undefined) {
        continue;
      }

      try {
        await DomainService.applyStatus(domain, status);
      } catch (error) {
        // One domain's failure must not stop the rest of the sweep
        signale.error(`[DOMAIN-VERIFICATION] Could not update ${domain.domain}:`, error);
      }
    }

    checked += domains.length;
  }

  signale.success(`[DOMAIN-VERIFICATION] Checked ${checked} domains`);
}

export const domainVerificationJob = defineJob({
  queue: domainVerificationQueue,
  process: checkDomainVerifications,
  // One run at a time, at most one a minute
  settings: {concurrency: 1, limiter: {max: 1, duration: 60000}},
  schedule: '*/5 * * * *',
});
