import {createServer, type Server} from 'node:net';
import type {AddressInfo} from 'node:net';

import {afterEach, describe, expect, it} from 'vitest';

import {createPrismaClient, poolConfig, serverOffersTls, statementNames} from '../client.js';

const BASE = 'postgresql://user:p%40ss@db.example.com:5432/plunk';

describe('poolConfig', () => {
  it('uses the timeouts Prisma 6 had, not those of the driver', () => {
    const {config} = poolConfig(BASE);

    expect(config).toMatchObject({connectionTimeoutMillis: 10_000, idleTimeoutMillis: 300_000, maxLifetimeSeconds: 0});
    expect(config.max).toBeGreaterThanOrEqual(3);
    expect(config.connectionString).toBe(BASE);
  });

  it('reads the Prisma parameters and leaves the others to the driver', () => {
    const {config, schema} = poolConfig(
      `${BASE}?connection_limit=7&pool_timeout=20&connect_timeout=3&schema=mail&application_name=plunk`,
    );

    expect(config).toMatchObject({max: 7, connectionTimeoutMillis: 20_000});
    expect(schema).toBe('mail');
    expect(config.connectionString).toBe(`${BASE}?application_name=plunk`);
  });

  it('waits without limit when pool_timeout is 0', () => {
    expect(poolConfig(`${BASE}?pool_timeout=0`).config.connectionTimeoutMillis).toBe(0);
  });

  it.each([
    ['', {rejectUnauthorized: false}, true],
    ['?sslmode=prefer', {rejectUnauthorized: false}, true],
    ['?sslmode=require', {rejectUnauthorized: false}, false],
    ['?sslmode=require&sslaccept=strict', {rejectUnauthorized: true}, false],
    ['?sslmode=verify-full', {rejectUnauthorized: true}, false],
    ['?sslmode=disable', false, false],
  ])('maps %j to the TLS settings Prisma 6 used', (query, ssl, preferTls) => {
    const result = poolConfig(BASE + query);

    expect(result.config.ssl).toEqual(ssl);
    expect(result.preferTls).toBe(preferTls);
  });
});

describe('statementNames', () => {
  const times = (n: number, run: () => unknown) => Array.from({length: n}, run);

  it('names a statement once it keeps coming back', () => {
    const name = statementNames(100);
    expect(times(6, () => name({sql: 'SELECT 1'}))).toEqual([...Array(4).fill(''), 'plunk_0', 'plunk_0']);
  });

  it('stops at the limit and keeps what it named', () => {
    const name = statementNames(1);
    times(5, () => name({sql: 'a'}));
    expect(times(9, () => name({sql: 'b'})).at(-1)).toBe('');
    expect(name({sql: 'a'})).toBe('plunk_0');
  });

  it('is off behind PgBouncer', () => {
    expect(poolConfig(BASE).preparedStatements).toBe(100);
    expect(poolConfig(`${BASE}?pgbouncer=true`).preparedStatements).toBe(0);
    expect(poolConfig(`${BASE}?statement_cache_size=0`).preparedStatements).toBe(0);
  });
});

describe('serverOffersTls', () => {
  let server: Server | undefined;
  afterEach(() => server?.close());

  const listen = async (answer: string) => {
    const running = createServer(socket => socket.once('data', () => socket.write(answer)));
    server = running;
    await new Promise<void>(resolve => running.listen(0, '127.0.0.1', resolve));
    return `postgresql://u:p@127.0.0.1:${(running.address() as AddressInfo).port}/db`;
  };

  it.each([
    ['S', true],
    ['N', false],
  ])('reads the answer %s', async (answer, offered) => {
    expect(await serverOffersTls(await listen(answer))).toBe(offered);
  });

  it('says no when nothing listens or answers', async () => {
    expect(await serverOffersTls('postgresql://u:p@127.0.0.1:1/db')).toBe(false);
    expect(await serverOffersTls(await listen(''), 50)).toBe(false);
  });
});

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
