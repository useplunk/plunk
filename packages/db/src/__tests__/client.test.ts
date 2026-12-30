import {expect, it} from 'vitest';

import {createPrismaClient} from '../client.js';

it('keeps a Date the same through a timestamp column and raw SQL, whatever the session time zone', async () => {
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set('options', '-c TimeZone=America/New_York');
  const client = createPrismaClient(url.toString());
  const at = new Date('2026-07-01T22:30:15.123Z');
  try {
    const [row] = await client.$queryRaw<{plain: Date; zoned: Date; same: boolean}[]>`
      SELECT (${at.toISOString()}::timestamptz AT TIME ZONE 'UTC')::timestamp(3) AS plain,
             ${at}::timestamptz AS zoned,
             ${at}::timestamp = (${at.toISOString()}::timestamptz AT TIME ZONE 'UTC') AS same
    `;
    expect(row).toEqual({plain: at, zoned: at, same: true});
  } finally {
    await client.$disconnect();
  }
});
