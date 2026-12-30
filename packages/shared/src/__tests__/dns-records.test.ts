import {describe, expect, it} from 'vitest';

import {buildDnsRecordGroups, quoteTxt, toDnsMessage, toZoneFile} from '../dns-records';

const TOKENS = ['tok1', 'tok2', 'tok3'];

describe('buildDnsRecordGroups', () => {
  it('returns only the DKIM records when SES has no region configured', () => {
    const groups = buildDnsRecordGroups({dkimTokens: TOKENS, mailFromSubdomain: 'plunk'});

    expect(groups.map(group => group.key)).toEqual(['sending']);
    expect(groups[0]?.records).toEqual([
      {key: 'dkim-0', type: 'CNAME', name: 'tok1._domainkey', value: 'tok1.dkim.amazonses.com'},
      {key: 'dkim-1', type: 'CNAME', name: 'tok2._domainkey', value: 'tok2.dkim.amazonses.com'},
      {key: 'dkim-2', type: 'CNAME', name: 'tok3._domainkey', value: 'tok3.dkim.amazonses.com'},
    ]);
  });

  it('adds MAIL FROM and inbound records under the configured subdomain and region', () => {
    const groups = buildDnsRecordGroups({dkimTokens: TOKENS, mailFromSubdomain: 'bounce', sesRegion: 'eu-west-1'});
    const byKey = Object.fromEntries(groups.map(group => [group.key, group]));

    expect(byKey['mail-from']?.records).toEqual([
      {key: 'mail-from-mx', type: 'MX', name: 'bounce', priority: 10, value: 'feedback-smtp.eu-west-1.amazonses.com'},
      {key: 'mail-from-spf', type: 'TXT', name: 'bounce', value: 'v=spf1 include:amazonses.com ~all'},
    ]);
    expect(byKey.inbound?.records).toEqual([
      {key: 'inbound-mx', type: 'MX', name: '@', priority: 10, value: 'inbound-smtp.eu-west-1.amazonaws.com'},
    ]);
  });
});

describe('toZoneFile', () => {
  const groups = buildDnsRecordGroups({dkimTokens: TOKENS, mailFromSubdomain: 'plunk', sesRegion: 'eu-west-1'});
  const zone = toZoneFile('example.com', groups);
  const records = zone.split('\n').filter(line => line && !line.startsWith(';') && !line.startsWith('$'));

  it('writes absolute, tab-separated BIND records', () => {
    expect(records).toEqual([
      'tok1._domainkey.example.com.\t3600\tIN\tCNAME\ttok1.dkim.amazonses.com. ; cf_tags=cf-proxied:false',
      'tok2._domainkey.example.com.\t3600\tIN\tCNAME\ttok2.dkim.amazonses.com. ; cf_tags=cf-proxied:false',
      'tok3._domainkey.example.com.\t3600\tIN\tCNAME\ttok3.dkim.amazonses.com. ; cf_tags=cf-proxied:false',
      'plunk.example.com.\t3600\tIN\tMX\t10 feedback-smtp.eu-west-1.amazonses.com.',
      'plunk.example.com.\t3600\tIN\tTXT\t"v=spf1 include:amazonses.com ~all"',
    ]);
  });

  // An apex MX imported beside the user's existing one would split their incoming mail.
  it('leaves the inbound MX record out', () => {
    expect(zone).not.toContain('inbound-smtp');
    expect(records.some(line => line.startsWith('example.com.'))).toBe(false);
  });

  it('declares the origin and default TTL and ends with a newline', () => {
    expect(zone).toContain('$ORIGIN example.com.\n$TTL 3600\n');
    expect(zone.endsWith('\n')).toBe(true);
  });

  it('works for subdomains', () => {
    const subdomainZone = toZoneFile('mail.example.co.uk', groups);
    expect(subdomainZone).toContain('tok1._domainkey.mail.example.co.uk.\t');
    expect(subdomainZone).toContain('plunk.mail.example.co.uk.\t');
  });

  it('writes only the DKIM records when there is no SES region', () => {
    const dkimOnly = toZoneFile('example.com', buildDnsRecordGroups({dkimTokens: TOKENS, mailFromSubdomain: 'plunk'}));
    expect(dkimOnly.match(/\tCNAME\t/g)).toHaveLength(3);
    expect(dkimOnly).not.toMatch(/\t(MX|TXT)\t/);
  });
});

describe('quoteTxt', () => {
  it('quotes and escapes TXT content', () => {
    expect(quoteTxt('v=spf1 ~all')).toBe('"v=spf1 ~all"');
    expect(quoteTxt('a "b" \\c')).toBe('"a \\"b\\" \\\\c"');
  });
});

describe('toDnsMessage', () => {
  const groups = buildDnsRecordGroups({dkimTokens: TOKENS, mailFromSubdomain: 'plunk', sesRegion: 'eu-west-1'});
  const message = toDnsMessage('example.com', groups);

  it('writes every field of a record, with its full name', () => {
    expect(message).toContain('Type: CNAME\nName: tok1._domainkey.example.com\nValue: tok1.dkim.amazonses.com');
    expect(message).toContain(
      'Type: MX\nName: plunk.example.com\nPriority: 10\nValue: feedback-smtp.eu-west-1.amazonses.com',
    );
  });

  // The reader would add it next to their own MX and split the incoming mail.
  it('leaves the inbound MX record out', () => {
    expect(message).not.toContain('inbound-smtp');
  });
});
