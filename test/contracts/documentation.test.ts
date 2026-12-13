import {readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';

import {ErrorCode} from '@plunk/types';
import {describe, expect, it} from 'vitest';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const normalize = (route: string) => route.replace(/\{(\w+)\}/g, ':$1').replace(/\/$/, '');

/** Every route an API key can call: the ones behind a key's permission, and the public /v1 API. */
function keyRoutes(): string[] {
  const directory = 'apps/api/src/controllers';
  const routes: string[] = [];

  for (const file of readdirSync(path.join(root, directory)).filter(name => name.endsWith('.ts'))) {
    const source = read(`${directory}/${file}`);
    const base = source.match(/@Controller\('([^']*)'\)/)?.[1];
    if (base === undefined) continue;

    // A route's decorators run from its verb to the method they decorate
    for (const [, verb, route, decorators] of source.matchAll(
      /@(Get|Post|Patch|Put|Delete)\('([^']*)'\)([\s\S]*?)(?:private|public) async /g,
    )) {
      const url = normalize(`/${[base, route].filter(Boolean).join('/')}`.replace(/\/+/g, '/'));
      if (url.startsWith('/v1/') || /require(Any)?Permission\(/.test(decorators!)) {
        routes.push(`${verb!.toUpperCase()} ${url}`);
      }
    }
  }
  return routes.sort();
}

describe('API documentation', () => {
  const routes = keyRoutes();

  it('lists every route an API key can call, and no others', () => {
    const page = read('apps/wiki/content/docs/api-reference/endpoints.mdx');
    const listed = [...page.matchAll(/^\| (GET|POST|PATCH|PUT|DELETE)\s*\| `([^`]+)`/gm)].map(([, verb, url]) => `${verb} ${url}`);

    expect(routes.length).toBeGreaterThan(80);
    expect(listed.sort()).toEqual(routes);
  });

  it('describes only routes that exist in the OpenAPI spec', () => {
    const spec = JSON.parse(read('apps/wiki/openapi.json')) as {paths: Record<string, Record<string, unknown>>};
    const described = Object.entries(spec.paths).flatMap(([url, methods]) =>
      Object.keys(methods).map(verb => `${verb.toUpperCase()} ${normalize(url)}`),
    );

    expect(described.filter(route => !routes.includes(route))).toEqual([]);
  });

  it('explains every error code', () => {
    const page = read('apps/wiki/content/docs/api-reference/errors.mdx');
    const explained = [...page.matchAll(/^\| `([A-Z_]+)` \|/gm)].map(match => match[1]!);

    expect(explained.sort()).toEqual(Object.values(ErrorCode).sort());
  });
});
