import {readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';

import {ErrorCode} from '@plunk/types';
import {describe, expect, it} from 'vitest';

import {ALTERNATIVES} from '../../apps/landing/src/content/alternatives.js';
import {COMPARISONS} from '../../apps/landing/src/content/comparisons/index.js';
import {FEATURES, featureHref} from '../../apps/landing/src/content/features.js';
import {FRAMEWORKS} from '../../apps/landing/src/content/frameworks.js';
import {hasMarkdownVariant} from '../../apps/landing/src/content/markdown-slugs.js';
import {FREE_EMAILS_PER_MONTH, PRICE_PER_EMAIL_EUR} from '../../apps/landing/src/lib/constants.js';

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
    ...COMPARISONS.map(({slug}) => `/vs/${slug}`),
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

  describe('price claims match lib/constants.ts', () => {
    const source = readdirSync(path.join(root, 'apps/landing/src'), {recursive: true, encoding: 'utf8'})
      .filter(file => /\.tsx?$/.test(file))
      .map(file => ({file, text: read(`apps/landing/src/${file}`)}));
    const claims = (pattern: RegExp, value: (match: RegExpMatchArray) => number) =>
      source.flatMap(({file, text}) => [...text.matchAll(pattern)].map(match => ({file, claim: match[0], value: value(match)})));
    const count = (digits: string) => Number(digits.replace(/,/g, ''));

    // Euro amounts are only ever Plunk's own price; competitors are quoted in dollars.
    it('states one price per email', () => {
      const wrong = [
        ...claims(/€(0\.\d+)/g, match => Number(match[1])),
        ...claims(/€(\d+) per ([\d,]+) emails/g, match => Number(match[1]) / count(match[2]!)),
      ].filter(({value}) => value !== PRICE_PER_EMAIL_EUR);
      expect(wrong).toEqual([]);
    });

    // Plunk's allowance is its "free plan"; competitors' are written as a "free tier" or in their table column.
    it('states one free allowance', () => {
      const found = [
        ...claims(/free (?:plan|one)[^.'"`]{0,40}?([\d,]+) emails/gi, match => count(match[1]!)),
        ...claims(/plunk: '([\d,]+) emails\/month'/g, match => count(match[1]!)),
      ];
      expect(found.length).toBeGreaterThan(20);
      expect(found.filter(({value}) => value !== FREE_EMAILS_PER_MONTH)).toEqual([]);
    });
  });

  // The landing page shows what an agent can do; the docs are where every tool is listed.
  it('lists every MCP tool in the MCP docs', () => {
    const tools = readdirSync(path.join(root, 'apps/mcp/src/tools')).flatMap(file =>
      file.endsWith('.ts') ? [...read(`apps/mcp/src/tools/${file}`).matchAll(/^\s*'plunk_(\w+)',$/gm)].map(match => match[1]!) : [],
    );
    const docs = read('apps/wiki/content/docs/(docs)/mcp-server.mdx');

    expect(tools.length).toBeGreaterThan(40);
    expect(tools.filter(tool => !docs.includes(`plunk_${tool}`))).toEqual([]);
  });
});
