import {describe, expect, it} from 'vitest';

import {redisOptions} from '../redis.js';

describe('redisOptions', () => {
  it('reads host, port, password and db', () => {
    expect(redisOptions('redis://:secret@redis:6380/2')).toEqual({
      host: 'redis',
      port: 6380,
      password: 'secret',
      db: 2,
      family: 0,
      protocol: 2,
    });
  });

  it('falls back to the default port and db', () => {
    expect(redisOptions('redis://localhost')).toEqual({host: 'localhost', port: 6379, db: 0, family: 0, protocol: 2});
  });

  it('keeps the username for ACL users', () => {
    expect(redisOptions('redis://plunk:password@redis:6379/1')).toMatchObject({
      username: 'plunk',
      password: 'password',
    });
  });

  it('decodes percent-encoded credentials', () => {
    expect(redisOptions('redis://us%40er:p%40ss%3Aword@redis:6379')).toMatchObject({
      username: 'us@er',
      password: 'p@ss:word',
    });
  });

  it('enables TLS for rediss:// URLs', () => {
    expect(redisOptions('rediss://default:secret@cache.example.com:6380')).toMatchObject({
      host: 'cache.example.com',
      tls: {},
    });
  });

  it('does not enable TLS for redis:// URLs', () => {
    expect(redisOptions('redis://localhost:6379').tls).toBeUndefined();
  });
});
