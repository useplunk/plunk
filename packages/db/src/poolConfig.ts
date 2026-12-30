import {readFileSync} from 'node:fs';

import {physicalCores} from './physicalCores.js';

/**
 * Prisma's own parameters in a database URL, and the pool settings Prisma 6 derived from them. The
 * `pg` driver knows none of these, and its defaults differ: 10 connections, no timeout, no TLS.
 */
export function poolConfig(databaseUrl: string) {
  const url = new URL(databaseUrl);
  const take = (name: string) => {
    const value = url.searchParams.get(name) ?? undefined;
    url.searchParams.delete(name);
    return value;
  };
  const seconds = (name: string, fallback: number) => Number(take(name) ?? fallback);

  const max = Number(take('connection_limit') ?? physicalCores() * 2 + 1);
  const connectTimeout = seconds('connect_timeout', 5);
  const poolTimeout = seconds('pool_timeout', 10);
  const idleTimeout = seconds('max_idle_connection_lifetime', 300);
  const maxLifetime = seconds('max_connection_lifetime', 0);
  const schema = take('schema');
  // A pooler in transaction mode hands the next query another connection, without the statements prepared on this one
  const pgbouncer = take('pgbouncer') === 'true';
  const preparedStatements = Number(take('statement_cache_size') ?? 100);

  // The driver reads `sslmode` too, but verifies certificates where Prisma accepted self-signed ones
  const sslMode = take('sslmode') ?? 'prefer';
  const caFile = take('sslcert');
  const verify = take('sslaccept') === 'strict' || sslMode.startsWith('verify-');

  return {
    config: {
      connectionString: url.toString(),
      max,
      // One timeout covers both waiting for a free connection and opening one. 0 waits forever
      connectionTimeoutMillis: poolTimeout === 0 ? 0 : Math.max(poolTimeout, connectTimeout) * 1000,
      idleTimeoutMillis: idleTimeout * 1000,
      maxLifetimeSeconds: maxLifetime,
      ssl: sslMode !== 'disable' && {rejectUnauthorized: verify, ...(caFile && {ca: readFileSync(caFile, 'utf8')})},
    },
    schema,
    /** How many statements to keep prepared on each connection */
    preparedStatements: pgbouncer ? 0 : preparedStatements,
    /** Use TLS if the server offers it: what a URL without `sslmode` means */
    preferTls: sslMode === 'prefer',
  };
}
