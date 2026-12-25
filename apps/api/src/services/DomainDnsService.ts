import {Resolver} from 'node:dns/promises';
import {buildDnsRecordGroups, type DnsRecord} from '@plunk/shared';
import type {DnsProvider, DnsRecordCheck, DomainDnsResponse} from '@plunk/types';
import signale from 'signale';

import {AWS_SES_REGION, MAIL_FROM_SUBDOMAIN} from '../app/constants.js';
import {redis, wrapRedis} from '../database/redis.js';

import {DomainService} from './DomainService.js';
import {Keys} from './keys.js';
import {WorkflowExecutionService} from './WorkflowExecutionService.js';

/** Shorter than the dashboard's polling, so several open tabs share one round of lookups. */
const RECORDS_CACHE_SECONDS = 5;

/** How often one domain may ask SES by itself. SES allows one lookup a second for the whole account. */
const CONFIRM_INTERVAL_SECONDS = 30;

const publicResolver = new Resolver({timeout: 2500, tries: 2});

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

interface Zone {
  /** The domain the zone is for: the sending domain itself or a parent of it. */
  name: string;
  nameservers: string[];
  /** Addresses of the nameservers; empty when they couldn't be resolved. */
  servers: string[];
}

function dnsErrorMeansNothingThere(error: unknown): boolean {
  const code = (error as {code?: string}).code;
  return code === 'ENOTFOUND' || code === 'ENODATA';
}

/** The zone a domain is in: its own when it is delegated, else the nearest parent's. */
async function findZone(domain: string): Promise<Zone> {
  const root = DomainService.rootDomain(domain);

  for (let name = domain; ; name = name.slice(name.indexOf('.') + 1)) {
    try {
      const nameservers = (await publicResolver.resolveNs(name)).map(host => host.toLowerCase());
      if (nameservers.length > 0) {
        const addresses = await Promise.all(
          nameservers.slice(0, 4).map(host => publicResolver.resolve4(host).catch(() => [])),
        );
        // Anyone can point their nameservers at an internal address; never query those.
        const servers = addresses.flat().filter(address => !WorkflowExecutionService.isPrivateIpv4(address));
        return {name, nameservers, servers};
      }
    } catch (error) {
      if (!dnsErrorMeansNothingThere(error)) break;
    }
    if (name === root) break;
  }

  return {name: root, nameservers: [], servers: []};
}

type Lookup = (type: DnsRecord['type'] | 'A', host: string) => Promise<string[] | undefined>;

/**
 * Lookups at the domain's own nameservers, which answer with a change as soon as it is saved where
 * public DNS can keep the old answer for hours. Public DNS is the fallback when they don't answer.
 * Undefined when neither does, so a record is never called missing on a failed lookup.
 */
function zoneLookup(servers: string[]): Lookup {
  const query = async (resolver: Resolver, type: DnsRecord['type'] | 'A', host: string): Promise<string[]> => {
    try {
      switch (type) {
        case 'A':
          return await resolver.resolve4(host);
        case 'CNAME':
          return await resolver.resolveCname(host);
        case 'MX':
          return (await resolver.resolveMx(host)).map(record => record.exchange);
        case 'TXT':
          return (await resolver.resolveTxt(host)).map(chunks => chunks.join(''));
      }
    } catch (error) {
      if (dnsErrorMeansNothingThere(error)) return [];
      throw error;
    }
  };

  let own: Resolver | undefined;
  if (servers.length > 0) {
    own = new Resolver({timeout: 1500, tries: 1});
    own.setServers(servers);
  }

  return async (type, host) => {
    if (own) {
      try {
        return await query(own, type, host);
      } catch {
        // Falls through to public DNS
      }
    }
    return query(publicResolver, type, host).catch(() => undefined);
  };
}

function hasRightValue(record: DnsRecord, values: string[]): boolean {
  if (record.type === 'TXT') {
    return values.some(value => /^v=spf1\b/i.test(value) && value.toLowerCase().includes('include:amazonses.com'));
  }
  // Every one, because SES refuses a MAIL FROM domain with a second MX record
  return values.length > 0 && values.every(value => value.toLowerCase().replace(/\.$/, '') === record.value);
}

async function checkRecord(
  record: DnsRecord,
  domain: string,
  zone: Zone,
  provider: DnsProvider | null,
  lookup: Lookup,
): Promise<DnsRecordCheck> {
  const {key} = record;
  const host = `${record.name}.${domain}`;

  const values = await lookup(record.type, host);
  if (values === undefined) return {key, status: 'unknown'};
  if (hasRightValue(record, values)) return {key, status: 'found'};

  // DNS forms add the zone to a name by themselves. Pasting the full name then doubles it, and
  // pasting our name for a subdomain drops the subdomain.
  const misplaced = [`${host}.${zone.name}`, ...(domain === zone.name ? [] : [`${record.name}.${zone.name}`])];
  for (const candidate of misplaced) {
    if (hasRightValue(record, (await lookup(record.type, candidate)) ?? [])) {
      return {key, status: 'misplaced', found: candidate};
    }
  }

  // A wildcard record answers for every name, which says nothing about this one.
  const isWildcard = async (type: DnsRecord['type'] | 'A', answers: string[]) => {
    const sibling = await lookup(type, `plunk-wildcard-check${host.slice(host.indexOf('.'))}`);
    return !!sibling && sibling.join() === answers.join();
  };

  if (values.length > 0) {
    return (await isWildcard(record.type, values))
      ? {key, status: 'missing'}
      : {key, status: 'different', found: values.join(', ')};
  }

  // Cloudflare answers for a proxied CNAME with its own addresses instead of the CNAME.
  if (record.type === 'CNAME' && provider?.name === 'Cloudflare') {
    const addresses = (await lookup('A', host)) ?? [];
    if (addresses.length > 0 && !(await isWildcard('A', addresses))) return {key, status: 'proxied'};
  }

  return {key, status: 'missing'};
}

export class DomainDnsService {
  /**
   * Where a domain's DNS is managed and which of its records are there right now. Once the records
   * that verify it are, SES is asked to confirm in the background; `verified` says so on a later call.
   */
  public static async check(domain: {
    id: string;
    domain: string;
    verified: boolean;
    dkimTokens: unknown;
  }): Promise<DomainDnsResponse> {
    const zone = await wrapRedis(Keys.Domain.zone(domain.id), () => findZone(domain.domain));
    const match = DNS_PROVIDERS.find(({nameserver}) => zone.nameservers.some(name => nameserver.test(name)));
    const provider = match ? {name: match.name, url: match.url} : null;

    const groups = buildDnsRecordGroups({
      dkimTokens: Array.isArray(domain.dkimTokens) ? (domain.dkimTokens as string[]) : [],
      mailFromSubdomain: MAIL_FROM_SUBDOMAIN,
      sesRegion: AWS_SES_REGION,
    });
    // Inbound is a choice, not something to be reported missing
    const expected = groups.filter(group => group.key !== 'inbound').flatMap(group => group.records);

    const records = await wrapRedis(
      Keys.Domain.dnsRecords(domain.id),
      () => {
        const lookup = zoneLookup(zone.servers);
        return Promise.all(expected.map(record => checkRecord(record, domain.domain, zone, provider, lookup)));
      },
      RECORDS_CACHE_SECONDS,
    );

    const sending = groups.find(group => group.key === 'sending')?.records ?? [];
    const isReady =
      sending.length > 0 && sending.every(({key}) => records.find(record => record.key === key)?.status === 'found');
    if (isReady && !domain.verified) await this.confirmWithSes(domain.id);

    return {provider, records, isReady, verified: domain.verified};
  }

  private static async confirmWithSes(domainId: string): Promise<void> {
    if (!(await redis.set(Keys.Domain.sesConfirmation(domainId), '1', 'EX', CONFIRM_INTERVAL_SECONDS, 'NX'))) return;

    // Not awaited: it can wait behind the sweep for its turn at SES
    void DomainService.checkVerification(domainId).catch((error: unknown) => {
      signale.error(`[DOMAIN] Could not confirm domain ${domainId} with SES:`, error);
    });
  }
}
