export interface DnsRecord {
  key: string;
  type: 'CNAME' | 'MX' | 'TXT';
  /** Relative to the domain; `@` is the domain itself. */
  name: string;
  /** Only MX records have one. */
  priority?: number;
  /** Hostnames without a trailing dot; TXT content without quotes. */
  value: string;
}

export interface DnsRecordGroup {
  key: 'sending' | 'mail-from' | 'inbound';
  records: DnsRecord[];
  /**
   * Whether the group goes into the zone file. Inbound is left out: an apex MX imported next
   * to the user's existing one splits their incoming mail between the two providers.
   */
  exportable: boolean;
}

interface DnsRecordInput {
  dkimTokens: string[];
  mailFromSubdomain: string;
  /** Unset on self-hosted instances without SES configured; the optional groups need it. */
  sesRegion?: string;
}

export function buildDnsRecordGroups({dkimTokens, mailFromSubdomain, sesRegion}: DnsRecordInput): DnsRecordGroup[] {
  const groups: DnsRecordGroup[] = [
    {
      key: 'sending',
      exportable: true,
      records: dkimTokens.map((token, index) => ({
        key: `dkim-${index}`,
        type: 'CNAME',
        name: `${token}._domainkey`,
        value: `${token}.dkim.amazonses.com`,
      })),
    },
  ];

  if (sesRegion) {
    groups.push(
      {
        key: 'mail-from',
        exportable: true,
        records: [
          {
            key: 'mail-from-mx',
            type: 'MX',
            name: mailFromSubdomain,
            priority: 10,
            value: `feedback-smtp.${sesRegion}.amazonses.com`,
          },
          {key: 'mail-from-spf', type: 'TXT', name: mailFromSubdomain, value: 'v=spf1 include:amazonses.com ~all'},
        ],
      },
      {
        key: 'inbound',
        exportable: false,
        records: [
          {key: 'inbound-mx', type: 'MX', name: '@', priority: 10, value: `inbound-smtp.${sesRegion}.amazonaws.com`},
        ],
      },
    );
  }

  return groups;
}

/** TXT content as it is written in a zone file and pasted into a provider's form. */
export function quoteTxt(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

const ZONE_TTL = 3600;

/**
 * Renders the exportable records as a BIND zone file, the format Cloudflare, Route 53 and
 * others import. Names are absolute (trailing dot) so the file means the same thing whether or
 * not the importer honours `$ORIGIN`. CNAMEs carry Cloudflare's `cf-proxied:false` tag because
 * a proxied DKIM record never verifies; other importers read it as a plain comment.
 */
export function toZoneFile(domain: string, groups: DnsRecordGroup[]): string {
  const apex = `${domain}.`;
  const lines = [
    `; DNS records for ${domain}, exported from Plunk`,
    '; Importing adds these records and keeps the ones already in your zone.',
    `$ORIGIN ${apex}`,
    `$TTL ${ZONE_TTL}`,
  ];

  for (const record of groups.filter(group => group.exportable).flatMap(group => group.records)) {
    const owner = record.name === '@' ? apex : `${record.name}.${apex}`;
    let data: string;
    switch (record.type) {
      case 'CNAME':
        data = `${record.value}. ; cf_tags=cf-proxied:false`;
        break;
      case 'MX':
        data = `${record.priority ?? 10} ${record.value}.`;
        break;
      case 'TXT':
        data = quoteTxt(record.value);
        break;
    }
    lines.push(`${owner}\t${ZONE_TTL}\tIN\t${record.type}\t${data}`);
  }

  return `${lines.join('\n')}\n`;
}

/**
 * The exportable records as a message to forward to whoever manages the DNS. Names are written in
 * full, because the reader has no page beside it that says what they are relative to.
 */
export function toDnsMessage(domain: string, groups: DnsRecordGroup[]): string {
  const records = groups.filter(group => group.exportable).flatMap(group => group.records);

  return [
    `Please add these DNS records for ${domain}, so we can send email from it with Plunk.`,
    ...records.map(record =>
      [
        `Type: ${record.type}`,
        `Name: ${record.name === '@' ? domain : `${record.name}.${domain}`}`,
        ...(record.priority === undefined ? [] : [`Priority: ${record.priority}`]),
        `Value: ${record.value}`,
      ].join('\n'),
    ),
    `If the DNS provider adds the domain to names itself, leave .${domain} off the end. On Cloudflare, set the CNAME records to "DNS only".`,
  ].join('\n\n');
}
