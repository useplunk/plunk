import {describe, expect, it} from 'vitest';

import {poolConfig} from '../poolConfig.js';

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

  it('prepares no statements behind PgBouncer', () => {
    expect(poolConfig(BASE).preparedStatements).toBe(100);
    expect(poolConfig(`${BASE}?pgbouncer=true`).preparedStatements).toBe(0);
    expect(poolConfig(`${BASE}?statement_cache_size=0`).preparedStatements).toBe(0);
  });
});
