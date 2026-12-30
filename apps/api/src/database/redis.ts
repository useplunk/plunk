import {Redis, type RedisOptions} from 'ioredis';

import {REDIS_URL} from '../app/constants.js';

/**
 * Connection options for a REDIS_URL, shared by the cache client and every BullMQ queue and
 * worker. Keeps the ACL username, enables TLS for rediss://, and resolves both IPv4 and IPv6
 * (family 0): managed hosts such as Railway expose Redis on IPv6 only.
 */
export function redisOptions(
  url: string,
): Pick<RedisOptions, 'host' | 'port' | 'username' | 'password' | 'db' | 'tls' | 'family' | 'protocol'> {
  const urlObj = new URL(url);
  return {
    host: urlObj.hostname,
    port: parseInt(urlObj.port || '6379', 10),
    ...(urlObj.username && {username: decodeURIComponent(urlObj.username)}),
    password: urlObj.password ? decodeURIComponent(urlObj.password) : undefined,
    db: parseInt(urlObj.pathname.slice(1) || '0', 10),
    family: 0,
    // RESP3, the default, needs Redis 6 and a HELLO that some managed hosts and proxies refuse
    protocol: 2,
    ...(urlObj.protocol === 'rediss:' && {tls: {}}),
  };
}

export const redis = new Redis(redisOptions(REDIS_URL));

export const REDIS_ONE_MINUTE = 60;
export const TEN_MINUTES_IN_SECONDS = 60 * 10;

/**
 * @param key The key for redis (use Keys#<type>)
 * @param fn The function to return a resource. Can be a promise
 * @param seconds The amount of seconds to hold this resource in redis for. Defaults to 60
 */
export async function wrapRedis<T>(key: string, fn: () => Promise<T>, seconds = REDIS_ONE_MINUTE): Promise<T> {
  const cached = await redis.get(key);
  if (cached) {
    return JSON.parse(cached);
  }

  const recent = await fn();

  if (recent) {
    await redis.set(key, JSON.stringify(recent), 'EX', seconds);
  }

  return recent;
}
