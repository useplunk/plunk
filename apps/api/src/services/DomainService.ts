import {Resolver} from 'node:dns/promises';
import React from 'react';
import signale from 'signale';
import {getDomain} from 'tldts';
import {DomainUnverifiedEmail, DomainVerifiedEmail, sendPlatformEmail} from '@plunk/email';
import {normalizeDomain} from '@plunk/shared';
import type {
  ApiKeyDomainRestriction,
  DmarcPolicy,
  DomainAuthenticationResponse,
  DomainCheckStatus,
  DomainDmarc,
} from '@plunk/types';
import {DASHBOARD_URI, LANDING_URI} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {redis, TEN_MINUTES_IN_SECONDS, wrapRedis} from '../database/redis.js';
import {ErrorCode, HttpException} from '../exceptions/index.js';
import {Keys} from './keys.js';
import {MembershipService} from './MembershipService.js';
import {NtfyService} from './NtfyService.js';
import {
  deleteIdentity,
  disableFeedbackForwarding,
  getDomainAuthentication,
  getDomainVerificationAttributes,
  verifyDomain,
} from './SESService.js';

/** SES caps identity lookups at 100 per call. */
const SES_IDENTITY_BATCH = 100;

// A short timeout: a slow nameserver should cost one unknown DMARC, not a hanging settings page.
const resolver = new Resolver({timeout: 2500, tries: 2});

function sesStatus(status: string | null): DomainCheckStatus {
  switch (status) {
    case null:
      return 'off';
    case 'Success':
      return 'pass';
    case 'Failed':
    case 'TemporaryFailure':
      return 'fail';
    default:
      return 'pending';
  }
}

/** The DMARC record at `_dmarc.<host>`: null when there is none, undefined when DNS didn't answer. */
async function dmarcRecord(host: string): Promise<Record<string, string> | null | undefined> {
  try {
    const records = await resolver.resolveTxt(`_dmarc.${host}`);
    const record = records.map(chunks => chunks.join('')).find(text => /^v=DMARC1\b/i.test(text.trim()));
    if (!record) return null;
    return Object.fromEntries(
      record
        .split(';')
        .map(tag => tag.trim().split('='))
        .filter(([key, value]) => key && value)
        .map(([key, value]) => [key!.trim().toLowerCase(), value!.trim().toLowerCase()]),
    );
  } catch (error) {
    const code = (error as {code?: string}).code;
    return code === 'ENOTFOUND' || code === 'ENODATA' ? null : undefined;
  }
}

function policy(value: string | undefined): DmarcPolicy | undefined {
  return value === 'none' || value === 'quarantine' || value === 'reject' ? value : undefined;
}

/** A subdomain without its own record falls under the root domain's, with its `sp` policy when set (RFC 7489 §6.6.3). */
async function lookupDmarc(domain: string, root: string): Promise<DomainDmarc> {
  const own = await dmarcRecord(domain);
  if (own === undefined) return {status: 'unknown'};
  if (own) return {status: 'found', policy: policy(own.p)};
  if (root === domain) return {status: 'missing'};

  const inherited = await dmarcRecord(root);
  if (inherited === undefined) return {status: 'unknown'};
  if (!inherited) return {status: 'missing'};
  return {status: 'found', policy: policy(inherited.sp) ?? policy(inherited.p), inheritedFrom: root};
}

export class DomainService {
  public static async id(id: string) {
    return wrapRedis(Keys.Domain.id(id), async () => {
      return prisma.domain.findUnique({where: {id}});
    });
  }

  /** How each of a project's domains authenticates. Cached briefly: DNS changes take minutes to land anyway. */
  public static async getAuthentication(projectId: string): Promise<DomainAuthenticationResponse> {
    return wrapRedis(
      Keys.Domain.authentication(projectId),
      async () => {
        const domains = await this.getProjectDomains(projectId);
        const ses = new Map<string, {dkim: string; mailFrom: string | null}>();
        for (let i = 0; i < domains.length; i += SES_IDENTITY_BATCH) {
          const batch = await getDomainAuthentication(domains.slice(i, i + SES_IDENTITY_BATCH).map(d => d.domain));
          batch.forEach((value, key) => ses.set(key.toLowerCase(), value));
        }

        const entries = await Promise.all(
          domains.map(async domain => {
            const identity = ses.get(domain.domain.toLowerCase());
            return [
              domain.id,
              {
                dkim: identity ? sesStatus(identity.dkim) : 'off',
                mailFrom: identity ? sesStatus(identity.mailFrom) : 'off',
                dmarc: await lookupDmarc(domain.domain, this.rootDomain(domain.domain)),
              },
            ] as const;
          }),
        );
        return Object.fromEntries(entries);
      },
      TEN_MINUTES_IN_SECONDS,
    );
  }

  public static async getProjectDomains(projectId: string) {
    return wrapRedis(Keys.Domain.project(projectId), async () => {
      return prisma.domain.findMany({
        where: {projectId},
        orderBy: {createdAt: 'desc'},
      });
    });
  }

  /**
   * Add a new domain to a project and start verification
   */
  public static async addDomain(projectId: string, rawDomain: string) {
    const domain = normalizeDomain(rawDomain);
    const dkimTokens = await verifyDomain(domain);

    const newDomain = await prisma.domain.create({
      data: {
        projectId,
        domain,
        verified: false,
        dkimTokens,
      },
      include: {
        project: {
          select: {name: true},
        },
      },
    });

    await NtfyService.notifyDomainAdded(domain, newDomain.project.name, projectId);

    return newDomain;
  }

  public static async checkVerification(domainId: string) {
    const domain = await prisma.domain.findUnique({where: {id: domainId}});

    if (!domain) {
      throw new Error('Domain not found');
    }

    const attributes = await getDomainVerificationAttributes(domain.domain);

    // If domain failed verification, retry
    if (attributes.status === 'Failed') {
      signale.warn(`[DOMAIN-SERVICE] Restarting verification for ${domain.domain}`);

      let attempt = 0;
      const maxAttempts = 5;
      let success = false;
      let delay = 5000;

      while (attempt < maxAttempts && !success) {
        try {
          await verifyDomain(domain.domain);
          success = true;
          signale.success(`[DOMAIN-SERVICE] Restarted verification for ${domain.domain}`);
        } catch (e: unknown) {
          const error = e as {Code?: string; name?: string; message?: string};
          if (error?.Code === 'Throttling' || error?.name === 'Throttling' || error?.message?.includes('Throttling')) {
            signale.warn(
              `[DOMAIN-SERVICE] Throttling detected, waiting ${delay / 1000} seconds (attempt ${attempt + 1})`,
            );
            await new Promise(r => setTimeout(r, delay));
            delay *= 2; // Exponential backoff
            attempt++;
          } else {
            signale.error(`[DOMAIN-SERVICE] Error restarting verification: ${error?.message || 'Unknown error'}`);
            throw e;
          }
        }
      }

      if (!success) {
        signale.error(
          `[DOMAIN-SERVICE] Failed to verify ${domain.domain} after ${maxAttempts} attempts due to throttling`,
        );
      }
    }

    // Update domain if verification status changed
    if (attributes.status === 'Success' && !domain.verified) {
      const updatedDomain = await prisma.domain.update({
        where: {id: domainId},
        data: {verified: true},
        include: {
          project: {
            select: {name: true, id: true},
          },
        },
      });

      try {
        await disableFeedbackForwarding(domain.domain);
        signale.info(`[DOMAIN-SERVICE] Disabled feedback forwarding for ${domain.domain}`);
      } catch (error) {
        signale.error(`[DOMAIN-SERVICE] Error disabling feedback forwarding for ${domain.domain}:`, error);
      }

      await NtfyService.notifyDomainVerified(domain.domain, updatedDomain.project.name, updatedDomain.project.id);

      try {
        // Use SETNX to atomically check and set the flag (prevents race conditions)
        const cacheKey = Keys.Domain.verifiedEmail(domainId);
        const ttl = 604800; // 7 days

        const wasSet = await redis.set(cacheKey, '1', 'EX', ttl, 'NX');
        if (wasSet) {
          const members = await MembershipService.getMembers(updatedDomain.project.id);
          const emails = members.map(m => m.email);
          if (emails.length > 0) {
            const template = React.createElement(DomainVerifiedEmail, {
              projectName: updatedDomain.project.name,
              projectId: updatedDomain.project.id,
              domain: domain.domain,
              dashboardUrl: DASHBOARD_URI,
              landingUrl: LANDING_URI,
            });
            await Promise.all(emails.map(email => sendPlatformEmail(email, 'Domain Verified Successfully', template)));
          }
        }
      } catch (emailError) {
        signale.error('[DOMAIN-EMAIL] Failed to send domain verified email:', emailError);
      }
    } else if (attributes.status !== 'Success' && domain.verified) {
      const updatedDomain = await prisma.domain.update({
        where: {id: domainId},
        data: {verified: false},
        include: {
          project: {
            select: {name: true, id: true},
          },
        },
      });

      await NtfyService.notifyDomainVerificationFailed(
        domain.domain,
        updatedDomain.project.name,
        updatedDomain.project.id,
      );

      try {
        // Use SETNX to atomically check and set the flag (prevents race conditions)
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const cacheKey = Keys.Domain.unverifiedEmail(domainId, year, month);
        const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const ttl = Math.floor((endOfMonth.getTime() - now.getTime()) / 1000);

        const wasSet = await redis.set(cacheKey, '1', 'EX', ttl, 'NX');
        if (wasSet) {
          const members = await MembershipService.getMembers(updatedDomain.project.id);
          const emails = members.map(m => m.email);
          if (emails.length > 0) {
            const template = React.createElement(DomainUnverifiedEmail, {
              projectName: updatedDomain.project.name,
              projectId: updatedDomain.project.id,
              domain: domain.domain,
              dashboardUrl: DASHBOARD_URI,
              landingUrl: LANDING_URI,
            });
            await Promise.all(emails.map(email => sendPlatformEmail(email, 'Domain Verification Failed', template)));
          }
        }
      } catch (emailError) {
        signale.error('[DOMAIN-EMAIL] Failed to send domain unverified email:', emailError);
      }
    }

    return {
      domain: domain.domain,
      tokens: attributes.tokens,
      status: attributes.status,
      verified: attributes.status === 'Success',
    };
  }

  public static async removeDomain(domainId: string) {
    const domain = await prisma.domain.findUnique({
      where: {id: domainId},
      include: {
        project: {
          select: {name: true, id: true},
        },
      },
    });

    if (!domain) {
      throw new Error('Domain not found');
    }

    const domainName = domain.domain;

    const templatesUsingDomain = await prisma.template.count({
      where: {
        projectId: domain.projectId,
        from: {
          contains: `@${domainName}`,
        },
      },
    });

    if (templatesUsingDomain > 0) {
      throw new HttpException(
        409,
        `Cannot delete domain: it is currently used in ${templatesUsingDomain} template(s). Update the templates first.`,
      );
    }

    // Check if domain is used in any workflow steps (via templates)
    const workflowStepsUsingDomain = await prisma.workflowStep.count({
      where: {
        workflow: {
          projectId: domain.projectId,
        },
        template: {
          from: {
            contains: `@${domainName}`,
          },
        },
      },
    });

    if (workflowStepsUsingDomain > 0) {
      throw new HttpException(
        409,
        `Cannot delete domain: it is currently used in ${workflowStepsUsingDomain} workflow step(s). Update the workflow templates first.`,
      );
    }

    const campaignsUsingDomain = await prisma.campaign.count({
      where: {
        projectId: domain.projectId,
        from: {
          contains: `@${domainName}`,
        },
        status: {
          in: ['DRAFT', 'SCHEDULED', 'SENDING'],
        },
      },
    });

    if (campaignsUsingDomain > 0) {
      throw new HttpException(
        409,
        `Cannot delete domain: it is currently used in ${campaignsUsingDomain} active campaign(s). Update or complete the campaigns first.`,
      );
    }

    await prisma.domain.delete({where: {id: domainId}});

    // Check if this domain is still attached to another project
    const domainExistsElsewhere = await prisma.domain.findFirst({
      where: {
        domain: domainName,
      },
    });

    // If domain is not used by any other project, remove it from AWS SES
    if (!domainExistsElsewhere) {
      try {
        await deleteIdentity(domainName);
        signale.info(`[DOMAIN] Removed AWS SES identity for ${domainName} (no longer used by any project)`);
      } catch (error) {
        // Log error but don't fail the domain removal if AWS cleanup fails
        signale.error(`[DOMAIN] Failed to remove AWS SES identity for ${domainName}:`, error);
      }
    } else {
      signale.info(
        `[DOMAIN] Keeping AWS SES identity for ${domainName} (still used by project ${domainExistsElsewhere.projectId})`,
      );
    }

    await NtfyService.notifyDomainRemoved(domainName, domain.project.name, domain.project.id);

    return true;
  }

  public static async getVerifiedDomains(projectId: string) {
    return prisma.domain.findMany({
      where: {
        projectId,
        verified: true,
      },
    });
  }

  /**
   * Verify that an email domain belongs to the specified project and is verified, and, for an API key
   * with a sending-domain limit, that the key may send from it.
   * @param email Full email address (e.g., "hello@example.com")
   * @param projectId Project ID to verify ownership
   * @param restriction The calling key's domain limit (`res.locals.auth.domainRestriction`); null or
   *   undefined when there is none (dashboard sessions, unrestricted keys)
   * @returns The verified domain object
   * @throws HttpException if domain not found in the project, not verified, or not allowed for the key
   */
  public static async verifyEmailDomain(
    email: string,
    projectId: string,
    restriction?: ApiKeyDomainRestriction | null,
  ) {
    const emailParts = email.split('@');
    if (emailParts.length !== 2) {
      throw new HttpException(400, 'Invalid email format');
    }

    const domainName = normalizeDomain(emailParts[1]!);

    // Scoped to the project: another project may have registered the same domain name.
    const domain = await prisma.domain.findUnique({
      where: {projectId_domain: {projectId, domain: domainName}},
    });

    if (!domain) {
      throw new HttpException(
        403,
        `Domain "${domainName}" is not registered in this project. Please add and verify this domain in your project settings.`,
      );
    }

    if (!domain.verified) {
      throw new HttpException(
        403,
        `Domain "${domainName}" is not verified. Please complete the DNS verification process in your domain settings.`,
      );
    }

    if (restriction) {
      await this.assertKeyMaySendFrom(domain.id, projectId, restriction);
    }

    return domain;
  }

  /**
   * Refuses a domain outside an API key's sending-domain limit. An empty limit (its last domain
   * was deleted) refuses everything rather than opening the key up.
   */
  public static async assertKeyMaySendFrom(
    domainId: string,
    projectId: string,
    restriction: ApiKeyDomainRestriction,
  ): Promise<void> {
    if (restriction.domainIds.includes(domainId)) {
      return;
    }

    const allowed = restriction.domainIds.length
      ? await prisma.domain.findMany({
          where: {id: {in: restriction.domainIds}, projectId},
          select: {domain: true},
          orderBy: {domain: 'asc'},
        })
      : [];

    const message = allowed.length
      ? `This API key can only send from: ${allowed.map(d => d.domain).join(', ')}.`
      : 'This API key cannot send from any domain: the domains it was limited to have been removed.';

    throw new HttpException(403, message, ErrorCode.API_KEY_DOMAIN_NOT_ALLOWED);
  }

  /**
   * For an API key with a sending-domain limit, checks every sender address an action would copy or
   * send from (duplicates, enabling a workflow, starting an execution). Does nothing without a
   * limit, so these actions behave as before for dashboard sessions and unrestricted keys.
   */
  public static async verifySenders(
    senders: Iterable<string | null | undefined>,
    projectId: string,
    restriction?: ApiKeyDomainRestriction | null,
  ): Promise<void> {
    if (!restriction) {
      return;
    }
    const unique = new Set([...senders].filter((s): s is string => !!s));
    for (const sender of unique) {
      await this.verifyEmailDomain(sender, projectId, restriction);
    }
  }

  /**
   * Extract the registrable root domain from a domain name using the Public Suffix List.
   * e.g. "mail.example.com" → "example.com", "mail.example.com.br" → "example.com.br"
   */
  private static rootDomain(domain: string): string {
    return getDomain(domain, {allowPrivateDomains: true}) ?? domain;
  }

  /**
   * Check whether the root domain of `domain` is owned by a disabled project.
   * Prevents subdomains from being added when the parent domain is flagged.
   */
  public static async checkSubdomainOfDisabledRoot(
    rawDomain: string,
  ): Promise<{blocked: boolean; projectName?: string; projectId?: string}> {
    const domain = normalizeDomain(rawDomain);
    const root = this.rootDomain(domain);

    // Only relevant when the submitted domain is actually a subdomain
    if (root === domain) {
      return {blocked: false};
    }

    const rootDomainRecord = await prisma.domain.findFirst({
      where: {domain: root},
      include: {
        project: {
          select: {id: true, name: true, disabled: true},
        },
      },
    });

    if (rootDomainRecord?.project.disabled) {
      return {
        blocked: true,
        projectName: rootDomainRecord.project.name,
        projectId: rootDomainRecord.project.id,
      };
    }

    return {blocked: false};
  }

  /**
   * Check if a domain is already linked to another project
   * Used when adding a new domain to verify if the user has access to the existing project
   * @param domain Domain name to check
   * @param userId User ID to check membership
   * @returns Object with exists flag and membership info
   */
  public static async checkDomainOwnership(rawDomain: string, userId?: string) {
    const existingDomain = await prisma.domain.findFirst({
      where: {domain: normalizeDomain(rawDomain)},
      include: {
        project: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!existingDomain) {
      return {exists: false};
    }

    let isMember = false;

    if (userId) {
      const membership = await prisma.membership.findUnique({
        where: {
          userId_projectId: {
            userId,
            projectId: existingDomain.project.id,
          },
        },
      });

      isMember = membership !== null;
    }

    return {
      exists: true,
      projectId: existingDomain.project.id,
      projectName: existingDomain.project.name,
      isMember,
    };
  }
}
