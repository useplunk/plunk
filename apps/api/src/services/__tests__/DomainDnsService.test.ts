import {randomUUID} from 'node:crypto';
import {Resolver} from 'node:dns/promises';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {MAIL_FROM_SUBDOMAIN} from '../../app/constants.js';
import {DomainDnsService} from '../DomainDnsService.js';
import {DomainService} from '../DomainService.js';

type Zone = Record<string, string[]>;

const dnsError = (code: string) => Object.assign(new Error(code), {code});

/** Answers every lookup from `records`, keyed like `CNAME host`. Anything else doesn't exist. */
function mockDns(records: Zone) {
  const answer = (type: string) => async (host: string) => {
    const values = records[`${type} ${host}`];
    if (!values) throw dnsError('ENOTFOUND');
    return values;
  };
  vi.spyOn(Resolver.prototype, 'resolveNs').mockImplementation(answer('NS'));
  vi.spyOn(Resolver.prototype, 'resolve4').mockImplementation(answer('A') as never);
  vi.spyOn(Resolver.prototype, 'resolveCname').mockImplementation(answer('CNAME'));
  vi.spyOn(Resolver.prototype, 'resolveMx').mockImplementation(async host =>
    (await answer('MX')(host)).map(exchange => ({exchange, priority: 10})),
  );
  vi.spyOn(Resolver.prototype, 'resolveTxt').mockImplementation(async host =>
    (await answer('TXT')(host)).map(text => [text]),
  );
}

const TOKENS = ['tok1', 'tok2', 'tok3'];
const OTHER_NS: Zone = {'NS example.com': ['ns1.example.net'], 'A ns1.example.net': ['192.0.2.53']};
const CLOUDFLARE_NS: Zone = {
  'NS example.com': ['kim.ns.cloudflare.com'],
  'A kim.ns.cloudflare.com': ['192.0.2.53'],
};

const dkim = (domain: string, tokens = TOKENS): Zone =>
  Object.fromEntries(tokens.map(token => [`CNAME ${token}._domainkey.${domain}`, [`${token}.dkim.amazonses.com`]]));

// A new id each time, so nothing comes from another test's cache
const domainOf = (domain = 'example.com', verified = false) => ({
  id: randomUUID(),
  domain,
  verified,
  dkimTokens: TOKENS,
});

async function statusOf(key: string, domain = domainOf()) {
  const {records} = await DomainDnsService.check(domain);
  return records.find(record => record.key === key);
}

describe('DomainDnsService', () => {
  beforeEach(() => {
    vi.spyOn(DomainService, 'checkVerification').mockResolvedValue({
      domain: 'example.com',
      tokens: TOKENS,
      status: 'Pending',
      verified: false,
    });
  });

  describe('provider', () => {
    it('names the provider the nameservers belong to', async () => {
      mockDns(CLOUDFLARE_NS);

      const {provider} = await DomainDnsService.check(domainOf());

      expect(provider).toEqual({name: 'Cloudflare', url: 'https://dash.cloudflare.com'});
    });

    it('uses the parent zone for a subdomain without its own nameservers', async () => {
      mockDns({'NS example.co.uk': ['ns1.domaincontrol.com']});

      const {provider} = await DomainDnsService.check(domainOf('mail.eu.example.co.uk'));

      expect(provider?.name).toBe('GoDaddy');
    });

    it.each([
      ['the provider is unknown', {'NS example.com': ['ns1.example.net']}],
      ['the domain does not exist', {}],
      ['the name only contains a provider name', {'NS example.com': ['ns.cloudflare.com.example.net']}],
    ])('is empty when %s', async (_label, zone) => {
      mockDns(zone as Zone);

      expect((await DomainDnsService.check(domainOf())).provider).toBeNull();
    });
  });

  describe('records', () => {
    it('reports each record on its own', async () => {
      mockDns({...OTHER_NS, ...dkim('example.com', ['tok1'])});

      const {records, isReady} = await DomainDnsService.check(domainOf());

      expect(records.map(({key, status}) => [key, status])).toEqual([
        ['dkim-0', 'found'],
        ['dkim-1', 'missing'],
        ['dkim-2', 'missing'],
        ['mail-from-mx', 'missing'],
        ['mail-from-spf', 'missing'],
      ]);
      expect(isReady).toBe(false);
    });

    it('shows the value a record has instead', async () => {
      mockDns({...OTHER_NS, 'CNAME tok1._domainkey.example.com': ['tok1.dkim.amazonses.com.example.com']});

      expect(await statusOf('dkim-0')).toEqual({
        key: 'dkim-0',
        status: 'different',
        found: 'tok1.dkim.amazonses.com.example.com',
      });
    });

    it('finds a record whose name has the domain twice', async () => {
      mockDns({...OTHER_NS, ...dkim('example.com.example.com')});

      expect(await statusOf('dkim-0')).toEqual({
        key: 'dkim-0',
        status: 'misplaced',
        found: 'tok1._domainkey.example.com.example.com',
      });
    });

    it('finds a record for a subdomain that was added to the parent', async () => {
      mockDns({...OTHER_NS, ...dkim('example.com')});

      expect(await statusOf('dkim-0', domainOf('mail.example.com'))).toEqual({
        key: 'dkim-0',
        status: 'misplaced',
        found: 'tok1._domainkey.example.com',
      });
    });

    it('recognises a record behind the Cloudflare proxy', async () => {
      mockDns({...CLOUDFLARE_NS, 'A tok1._domainkey.example.com': ['104.16.0.1']});

      expect(await statusOf('dkim-0')).toEqual({key: 'dkim-0', status: 'proxied'});
      expect(await statusOf('dkim-1')).toEqual({key: 'dkim-1', status: 'missing'});
    });

    it('does not take a wildcard record for one of ours', async () => {
      mockDns({
        ...CLOUDFLARE_NS,
        'A tok1._domainkey.example.com': ['104.16.0.1'],
        'A plunk-wildcard-check._domainkey.example.com': ['104.16.0.1'],
        'CNAME tok2._domainkey.example.com': ['shop.example.net'],
        'CNAME plunk-wildcard-check._domainkey.example.com': ['shop.example.net'],
      });

      expect(await statusOf('dkim-0')).toEqual({key: 'dkim-0', status: 'missing'});
      expect(await statusOf('dkim-1')).toEqual({key: 'dkim-1', status: 'missing'});
    });

    it('refuses a second MX record on the MAIL FROM domain, as SES does', async () => {
      const host = `MX ${MAIL_FROM_SUBDOMAIN}.example.com`;
      const ours = `feedback-smtp.${process.env.AWS_SES_REGION}.amazonses.com`;

      mockDns({...OTHER_NS, [host]: [ours]});
      expect((await statusOf('mail-from-mx'))?.status).toBe('found');

      mockDns({...OTHER_NS, [host]: [ours, 'mx.example.net']});
      expect((await statusOf('mail-from-mx'))?.status).toBe('different');
    });

    it('does not call a record missing when DNS does not answer', async () => {
      mockDns(OTHER_NS);
      vi.spyOn(Resolver.prototype, 'resolveCname').mockRejectedValue(dnsError('ETIMEOUT'));

      expect(await statusOf('dkim-0')).toEqual({key: 'dkim-0', status: 'unknown'});
    });

    it('falls back to public DNS when the nameservers do not answer', async () => {
      mockDns({...OTHER_NS, ...dkim('example.com')});
      vi.mocked(Resolver.prototype.resolveCname).mockRejectedValueOnce(dnsError('ETIMEOUT'));

      expect((await statusOf('dkim-0'))?.status).toBe('found');
    });

    it('never queries a nameserver on an internal address', async () => {
      const setServers = vi.spyOn(Resolver.prototype, 'setServers');
      mockDns({'NS example.com': ['ns1.example.net', 'ns2.example.net'], 'A ns1.example.net': ['10.0.0.2']});
      await DomainDnsService.check(domainOf());
      expect(setServers).not.toHaveBeenCalled();

      mockDns({
        'NS example.com': ['ns1.example.net', 'ns2.example.net'],
        'A ns1.example.net': ['169.254.169.254'],
        'A ns2.example.net': ['192.0.2.53'],
      });
      await DomainDnsService.check(domainOf());
      expect(setServers).toHaveBeenCalledExactlyOnceWith(['192.0.2.53']);
    });
  });

  describe('confirmation by SES', () => {
    it('is asked for once the records are there, and not again right away', async () => {
      mockDns({...OTHER_NS, ...dkim('example.com')});
      const domain = domainOf();

      expect((await DomainDnsService.check(domain)).isReady).toBe(true);
      await DomainDnsService.check(domain);

      expect(DomainService.checkVerification).toHaveBeenCalledExactlyOnceWith(domain.id);
    });

    it('is not asked for while a record is missing', async () => {
      mockDns({...OTHER_NS, ...dkim('example.com', ['tok1', 'tok2'])});

      await DomainDnsService.check(domainOf());

      expect(DomainService.checkVerification).not.toHaveBeenCalled();
    });

    it('is not asked for a verified domain', async () => {
      mockDns({...OTHER_NS, ...dkim('example.com')});

      const result = await DomainDnsService.check(domainOf('example.com', true));

      expect(result).toMatchObject({isReady: true, verified: true});
      expect(DomainService.checkVerification).not.toHaveBeenCalled();
    });
  });
});
