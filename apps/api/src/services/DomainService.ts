import {Resolver} from 'node:dns/promises';
import React from 'react';
import signale from 'signale';
import {getDomain} from 'tldts';
import {DomainUnverifiedEmail, DomainVerifiedEmail} from '@plunk/email';
import {normalizeDomain} from '@plunk/shared';
import type {
  DmarcPolicy,
  DnsProvider,
  DomainAuthenticationResponse,
  DomainCheckStatus,
  DomainDmarc,
  DomainDnsResponse,
  DomainVerificationStatus,
} from '@plunk/types';
import type {ApiKeyDomainRestriction} from '../middleware/authContext.js';
import {DASHBOARD_URI, LANDING_URI} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {redis, TEN_MINUTES_IN_SECONDS, wrapRedis} from '../database/redis.js';
import {ErrorCode, HttpException, NotFound} from '../exceptions/index.js';
import {Keys} from './keys.js';
import {MembershipService} from './MembershipService.js';
import {NtfyService} from './NtfyService.js';
import {
  deleteIdentity,
  disableFeedbackForwarding,
  getDomainAuthentication,
  getDomainVerificationAttributes,
  getIdentities,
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

/** Nameserver hostnames of the DNS hosts our customers are most likely to use. */
const DNS_PROVIDERS: (DnsProvider & {nameserver: RegExp})[] = [
  {name: 'Cloudflare', url: 'https://dash.cloudflare.com', nameserver: /\.ns\.cloudflare\.com$/},
  {name: 'GoDaddy', url: 'https://dcc.godaddy.com/control/portfolio', nameserver: /\.domaincontrol\.com$/},
  {name: 'Namecheap', url: 'https://ap.www.namecheap.com/domains/list', nameserver: /\.registrar-servers\.com$/},
  {
    name: 'Route 53',
    url: 'https://console.aws.amazon.com/route53/v2/hostedzones',
    nameserver: /\.awsdns-\d+\.(com|net|org|co\.uk)$/,
  },
  {name: 'Vercel', url: 'https://vercel.com/dashboard/domains', nameserver: /\.vercel-dns\.com$/},
  {name: 'Hostinger', url: 'https://hpanel.hostinger.com/domains', nameserver: /\.dns-parking\.com$/},
  {name: 'Porkbun', url: 'https://porkbun.com/account/domainsSpeedy', nameserver: /\.porkbun\.com$/},
  {
    name: 'DigitalOcean',
    url: 'https://cloud.digitalocean.com/networking/domains',
    nameserver: /^ns\d\.digitalocean\.com$/,
  },
  {name: 'Squarespace', url: 'https://account.squarespace.com/domains', nameserver: /\.squarespacedns\.com$/},
  {name: 'IONOS', url: 'https://my.ionos.com/domains', nameserver: /\.ui-dns\.(com|org|de|biz)$/},
  {name: 'OVHcloud', url: 'https://www.ovh.com/manager', nameserver: /\.(ovh\.net|anycast\.me)$/},
  {name: 'Gandi', url: 'https://admin.gandi.net/domain', nameserver: /\.gandi\.net$/},
  {name: 'Wix', url: 'https://manage.wix.com/account/domains', nameserver: /\.wixdns\.net$/},
];

/** The nameservers of the zone a domain is in: its own when it is delegated, else those of the nearest parent. */
async function lookupNameservers(domain: string, root: string): Promise<string[]> {
  for (let host = domain; ; host = host.slice(host.indexOf('.') + 1)) {
    try {
      const nameservers = await resolver.resolveNs(host);
      if (nameservers.length > 0) return nameservers.map(name => name.toLowerCase());
    } catch (error) {
      const code = (error as {code?: string}).code;
      if (code !== 'ENOTFOUND' && code !== 'ENODATA') return [];
    }
    if (host === root) return [];
  }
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

  /** Where a domain's DNS is managed, so the dashboard can name it and link there. */
  public static async getDns(domain: {id: string; domain: string}): Promise<DomainDnsResponse> {
    return wrapRedis(
      Keys.Domain.dns(domain.id),
      async () => {
        const nameservers = await lookupNameservers(domain.domain, this.rootDomain(domain.domain));
        const match = DNS_PROVIDERS.find(({nameserver}) => nameservers.some(name => nameserver.test(name)));
        return {provider: match ? {name: match.name, url: match.url} : null};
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

    await this.invalidate(newDomain);
    await NtfyService.notifyDomainAdded(domain, newDomain.project.name, projectId);

    return newDomain;
  }

  /** Drop every cached read of a domain: by id, the project's list, and its authentication summary. */
  public static async invalidate(domain: {id: string; projectId: string}) {
    await redis.del(
      Keys.Domain.id(domain.id),
      Keys.Domain.project(domain.projectId),
      Keys.Domain.authentication(domain.projectId),
    );
  }

  /** Check one domain with SES now (the dashboard's "check" button) and store the result. */
  public static async checkVerification(domainId: string): Promise<DomainVerificationStatus> {
    const domain = await prisma.domain.findUnique({where: {id: domainId}});

    if (!domain) {
      throw new NotFound('domain');
    }

    // Verified-ness comes from the identity status, the same source the five-minute sweep reads,
    // so the button and the sweep cannot disagree. The DKIM lookup only supplies the tokens.
    const [identities, attributes] = await Promise.all([
      getIdentities([domain.domain]),
      getDomainVerificationAttributes(domain.domain),
    ]);
    const status = identities[0]?.status ?? 'NotStarted';

    await this.applyStatus(domain, status);

    return {
      domain: domain.domain,
      tokens: attributes.tokens,
      status,
      verified: status === 'Success',
    };
  }

  /**
   * Store what SES says about a domain, and act on a change: a newly verified domain gets feedback
   * forwarding switched off and its members told; a domain that lost verification has its members
   * told (at most once a month). A failed verification is restarted. Shared by the dashboard check
   * and the sweep. Writes nothing when the status is unchanged.
   */
  public static async applyStatus(
    domain: {id: string; domain: string; projectId: string; verified: boolean},
    sesStatus: string,
  ): Promise<void> {
    if (sesStatus === 'Failed') {
      // One attempt: on failure the next sweep, five minutes on, tries again
      try {
        await verifyDomain(domain.domain);
        signale.warn(`[DOMAIN] Restarted verification for ${domain.domain}`);
      } catch (error) {
        signale.error(`[DOMAIN] Could not restart verification for ${domain.domain}:`, error);
      }
    }

    const verified = sesStatus === 'Success';
    if (verified === domain.verified) {
      return;
    }

    // Conditional, so of two checks racing on the same change only one notifies
    const changed = await prisma.domain.updateMany({
      where: {id: domain.id, verified: domain.verified},
      data: {verified},
    });
    await this.invalidate(domain);
    if (changed.count === 0) {
      return;
    }

    const project = await prisma.project.findUniqueOrThrow({where: {id: domain.projectId}, select: {name: true}});

    if (verified) {
      signale.success(`[DOMAIN] ${domain.domain} is now verified`);
      try {
        await disableFeedbackForwarding(domain.domain);
      } catch (error) {
        signale.error(`[DOMAIN] Could not disable feedback forwarding for ${domain.domain}:`, error);
      }
      await NtfyService.notifyDomainVerified(domain.domain, project.name, domain.projectId);
    } else {
      signale.warn(`[DOMAIN] ${domain.domain} is no longer verified`);
      await NtfyService.notifyDomainVerificationFailed(domain.domain, project.name, domain.projectId);
    }

    // Once a week for a verification, once a month for a loss, however often the domain flaps
    const now = new Date();
    const notice = verified
      ? {key: Keys.Domain.verifiedEmail(domain.id), ttl: 7 * 24 * 60 * 60}
      : {
          key: Keys.Domain.unverifiedEmail(domain.id, now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0')),
          ttl: Math.floor((new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime() - now.getTime()) / 1000),
        };

    if (await redis.set(notice.key, '1', 'EX', notice.ttl, 'NX')) {
      const Template = verified ? DomainVerifiedEmail : DomainUnverifiedEmail;
      await MembershipService.emailMembers(
        domain.projectId,
        verified ? 'Domain Verified Successfully' : 'Domain Verification Failed',
        React.createElement(Template, {
          projectName: project.name,
          projectId: domain.projectId,
          domain: domain.domain,
          dashboardUrl: DASHBOARD_URI,
          landingUrl: LANDING_URI,
        }),
      );
    }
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
      throw new NotFound('domain');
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
    await this.invalidate(domain);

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
