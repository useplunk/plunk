import {readFileSync} from 'node:fs';
import {connect} from 'node:net';
import {availableParallelism} from 'node:os';

import {PrismaPg} from '@prisma/adapter-pg';

import {PrismaClient} from './generated/client.js';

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

/** Hyper-threads do not count, as in Prisma 6: a pool twice the size could exhaust the server's connections. */
function physicalCores(): number {
  try {
    const cores = new Set(
      readFileSync('/proc/cpuinfo', 'utf8')
        .split('\n\n')
        .map(cpu => [/^physical id\s*:.*$/m.exec(cpu)?.[0], /^core id\s*:.*$/m.exec(cpu)?.[0]])
        .filter(([, core]) => core)
        .map(ids => ids.join()),
    );
    if (cores.size > 0) return cores.size;
  } catch {
    // Not Linux
  }
  return availableParallelism();
}

/** Asks as the PostgreSQL protocol does: an SSLRequest, answered with one byte, S or N. */
export function serverOffersTls(databaseUrl: string, timeoutMs = 5000): Promise<boolean> {
  const url = new URL(databaseUrl);
  // A socket directory, which never uses TLS
  if (url.searchParams.get('host')?.startsWith('/')) return Promise.resolve(false);

  return new Promise(resolve => {
    const socket = connect({
      host: url.searchParams.get('host') ?? decodeURIComponent(url.hostname).replace(/^\[|\]$/g, ''),
      port: Number(url.port || 5432),
    });
    const finish = (offered: boolean) => {
      socket.destroy();
      resolve(offered);
    };
    socket.setTimeout(timeoutMs, () => finish(false));
    // An unreachable server is reported by the connection that follows
    socket.once('error', () => finish(false));
    socket.once('connect', () => socket.write(Buffer.from([0, 0, 0, 8, 4, 210, 22, 47])));
    socket.once('data', answer => finish(answer.toString('latin1', 0, 1) === 'S'));
  });
}

/**
 * Names the statements worth keeping prepared, so Postgres plans them once per connection. Only ones
 * that keep coming back, and no more than `limit`: the driver never drops a prepared statement, and an
 * `IN` list has a different text for every length.
 */
export function statementNames(limit: number): (query: {sql: string}) => string {
  const names = new Map<string, string>();
  const seen = new Map<string, number>();

  return ({sql}) => {
    const known = names.get(sql);
    // The driver takes an empty name as none
    if (known || names.size >= limit) return known ?? '';

    const count = (seen.get(sql) ?? 0) + 1;
    if (count < 5) {
      if (seen.size >= 1000) seen.clear();
      seen.set(sql, count);
      return '';
    }

    seen.delete(sql);
    const name = `plunk_${names.size}`;
    names.set(sql, name);
    return name;
  };
}

/** Takes the same database URLs, with the same parameters, as Prisma 6 did. */
export function createPrismaClient(databaseUrl: string): PrismaClient {
  const {config, schema, preferTls, preparedStatements} = poolConfig(databaseUrl);
  const statementNameGenerator = statementNames(preparedStatements);

  return new PrismaClient({
    adapter: {
      provider: 'postgres',
      adapterName: '@prisma/adapter-pg',
      connect: async () => {
        const ssl = preferTls && !(await serverOffersTls(databaseUrl)) ? false : config.ssl;
        return new PrismaPg({...config, ssl}, {schema, statementNameGenerator}).connect();
      },
    },
  });
}
