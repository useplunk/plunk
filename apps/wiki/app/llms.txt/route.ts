import type * as PageTree from 'fumadocs-core/page-tree';

import {DISCORD_URL, REPO_URL, WEBSITE_URL} from '@/lib/layout.shared';
import {source} from '@/lib/source';

export const revalidate = false;

// Same default as middleware.ts; the production placeholder is rewritten at container startup.
const WIKI_URI = process.env.NEXT_PUBLIC_WIKI_URI || 'http://localhost:1000';

function pageLine(item: PageTree.Item): string {
  const page = source.getPage(item.url.split('/').filter(Boolean));
  const url = `${WIKI_URI}${item.url === '/' ? '/index' : item.url}.md`;
  const description = page?.data.description ? `: ${page.data.description}` : '';
  return `- [${page?.data.title ?? String(item.name)}](${url})${description}`;
}

/** One `##` per section, `###` per sidebar separator: the same outline as the sidebar. */
function sectionLines(folder: PageTree.Folder): string[] {
  const lines = [`## ${String(folder.name)}`, ''];
  if (folder.index) lines.push(pageLine(folder.index));

  for (const child of folder.children) {
    if (child.type === 'separator') lines.push('', `### ${String(child.name)}`, '');
    else if (child.type === 'page') lines.push(pageLine(child));
  }

  return [...lines, ''];
}

/** llms.txt (https://llmstxt.org), generated from the page tree so it always lists every page. */
export function GET() {
  const sections = source
    .getPageTree()
    .children.filter((node): node is PageTree.Folder => node.type === 'folder')
    .flatMap(sectionLines);

  const body = [
    '# Plunk Documentation',
    '',
    '> Documentation for Plunk, an open-source email platform for developers: sending, contacts, campaigns and workflows, the REST API, and self-hosting.',
    '',
    `Every page is available as Markdown by appending \`.md\` to its path (for example, \`${WIKI_URI}/contacts.md\`), or by requesting the page URL with \`Accept: text/markdown\`. API reference pages render the OpenAPI operation, with parameters, request and response schemas and a sample curl, into the Markdown.`,
    '',
    `The full OpenAPI specification is at [${WIKI_URI}/openapi.json](${WIKI_URI}/openapi.json).`,
    '',
    ...sections,
    '## Optional',
    '',
    `- [Marketing site](${WEBSITE_URL})`,
    `- [GitHub repository](${REPO_URL})`,
    `- [Discord community](${DISCORD_URL})`,
    '',
  ].join('\n');

  return new Response(body, {headers: {'Content-Type': 'text/plain; charset=utf-8'}});
}
