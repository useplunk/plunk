import {readFileSync} from 'node:fs';
import path from 'node:path';

import {describe, expect, it} from 'vitest';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const names = (text: string, pattern: RegExp) => new Set([...text.matchAll(pattern)].map(match => match[1]!));

const code = ['apps/api/src/app/constants.ts', 'apps/smtp/src/server.ts', 'packages/shared/src/attachments.ts']
  .map(read)
  .join('\n');
const compose = read('docker-compose.yml');
const container = compose.slice(compose.indexOf('\n  plunk:\n'), compose.indexOf('\nvolumes:\n'));

/** Every setting the API, worker and SMTP server read. */
const settings = new Set([
  ...names(code, /validateEnv(?:<[^>]*>)?\(\s*'([A-Z0-9_]+)'/g),
  ...names(code, /process\.env\.([A-Z0-9_]+)/g),
  ...names(code, /setting\('([A-Z0-9_]+)'/g),
]);
const documented = names(
  read('apps/wiki/content/docs/self-hosting/environment-variables.mdx'),
  /^\| `([A-Z0-9_]+)`/gm,
);

const missing = (from: Set<string>, exempt: string[] = []) =>
  [...settings].filter(name => !from.has(name) && !exempt.includes(name)).sort();

/** Fixed by the image's entrypoint, so setting them does nothing. */
const FIXED_IN_IMAGE = ['CERT_PATH', 'ACME_JSON_PATH'];
/** Built by docker-compose.yml from DB_PASSWORD and its own services. */
const SET_BY_COMPOSE = ['NODE_ENV', 'PORT', 'DATABASE_URL', 'DIRECT_DATABASE_URL', 'REDIS_URL'];

describe('environment variables', () => {
  it('finds the settings in the code', () => {
    expect(settings.size).toBeGreaterThan(60);
  });

  it('reach the container through docker-compose.yml', () => {
    expect(missing(names(container, /^ {6}([A-Z0-9_]+):/gm), [...FIXED_IN_IMAGE, 'PORT'])).toEqual([]);
  });

  it('are documented', () => {
    expect(missing(documented, FIXED_IN_IMAGE)).toEqual([]);
  });

  it('are in the self-hosting template', () => {
    const template = names(read('.env.self-host.example'), /^#? ?([A-Z0-9_]+)=/gm);
    expect(missing(template, [...FIXED_IN_IMAGE, ...SET_BY_COMPOSE])).toEqual([]);
  });

  it('are in the development template', () => {
    expect(missing(names(read('apps/api/.env.example'), /^#? ?([A-Z0-9_]+)=/gm), FIXED_IN_IMAGE)).toEqual([]);
  });

  it('that a compose user can set are documented', () => {
    const offered = names(compose, /\$\{([A-Z0-9_]+)/g);
    expect([...offered].filter(name => !documented.has(name)).sort()).toEqual([]);
  });
});
