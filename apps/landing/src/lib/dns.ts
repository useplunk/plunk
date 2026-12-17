interface DnsAnswer {
  data: string;
}

/** The domain someone means, whether they type it, paste a URL or keep the www. */
export function cleanDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^www\./, '');
}

/** The records of one type at a name, read over HTTPS since a browser can't make DNS queries. Throws when the lookup fails. */
export async function queryDns(name: string, type: 'TXT' | 'MX'): Promise<string[]> {
  const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, {
    headers: {Accept: 'application/dns-json'},
  });
  if (!res.ok) throw new Error('DNS lookup failed');

  const {Answer} = (await res.json()) as {Answer?: DnsAnswer[]};
  const records = (Answer ?? []).map(answer => answer.data);
  // A TXT record longer than 255 characters comes as several quoted strings
  return type === 'TXT' ? records.map(record => record.replace(/^"|"$/g, '').replace(/"\s*"/g, '')) : records;
}

/** The `key=value` tags of a DKIM or DMARC record. */
export function parseTags(record: string): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const part of record.split(';')) {
    const separator = part.indexOf('=');
    const key = part.slice(0, Math.max(separator, 0)).trim();
    if (key) tags[key] = part.slice(separator + 1).trim();
  }
  return tags;
}
