import {readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';

import {ErrorCode} from '@plunk/types';
import {describe, expect, it} from 'vitest';

import {ALTERNATIVES} from '../../apps/landing/src/content/alternatives.js';
import {FEATURES, featureHref} from '../../apps/landing/src/content/features.js';
import {FRAMEWORKS} from '../../apps/landing/src/content/frameworks.js';
import {hasMarkdownVariant} from '../../apps/landing/src/content/markdown-slugs.js';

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

describe('landing site', () => {
  const directory = 'apps/landing/src/pages';
  const pages = [
    ...readdirSync(path.join(root, directory), {recursive: true, encoding: 'utf8'})
      .filter(file => file.endsWith('.tsx') && !/^(_|404|api\/)|\[/.test(file))
      .map(file => `/${file.replace(/(^|\/)index\.tsx$|\.tsx$/, '')}`),
    ...FRAMEWORKS.map(({slug}) => `/send-email/${slug}`),
    ...ALTERNATIVES.map(({slug}) => `/alternatives/${slug}`),
  ].sort();

  it('lists every page in llms.txt, marking the ones with a Markdown version', () => {
    const links = [...read('apps/landing/public/llms.txt').matchAll(/\(https:\/\/www\.useplunk\.com(\/[^)]*)\)/g)]
      .map(match => match[1]!)
      .filter(link => link !== '/discord');

    const expected = pages.map(page => (hasMarkdownVariant(page) ? `${page === '/' ? '/index' : page}.md` : page));
    expect(links.sort()).toEqual(expected.sort());
  });

  it('links every feature page', () => {
    expect(FEATURES.map(featureHref).sort()).toEqual(pages.filter(page => page.startsWith('/features/')));
  });

  it('shows every MCP tool on the MCP page', () => {
    const tools = readdirSync(path.join(root, 'apps/mcp/src/tools')).flatMap(file =>
      file.endsWith('.ts') ? [...read(`apps/mcp/src/tools/${file}`).matchAll(/^\s*'plunk_(\w+)',$/gm)].map(match => match[1]!) : [],
    );
    const groups = read('apps/landing/src/pages/features/mcp.tsx').split('const READ_TOOLS')[0]!;
    const shown = [...groups.matchAll(/(?:read|write): \[([^\]]*)\]/g)].flatMap(match =>
      [...match[1]!.matchAll(/'(\w+)'/g)].map(name => name[1]!),
    );

    // Only on the hosted server, which the page doesn't offer yet
    const hostedOnly = ['add_domain', 'create_project', 'get_setup_status', 'list_projects'];

    expect(tools.length).toBeGreaterThan(40);
    expect([...shown, ...hostedOnly].sort()).toEqual(tools.sort());
  });
});
