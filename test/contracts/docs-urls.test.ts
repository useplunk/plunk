import {rehypeCode, rehypeCodeDefaultOptions} from 'fumadocs-core/mdx-plugins/rehype-code';
import {describe, expect, it} from 'vitest';

import {joinSameStyleTokens} from '../../apps/wiki/lib/remark-replace-env.mjs';

/** Self-hosted containers swap this URL with a text search over the built docs, see docker/replace-urls-optimized.sh. */
const API_URL = 'https://next-api.useplunk.com';

function texts(node: {type: string; value?: string; children?: unknown[]}): string[] {
  if (node.type === 'text') return [node.value ?? ''];
  return (node.children ?? []).flatMap(child => texts(child as typeof node));
}

describe('Docs code samples', () => {
  it.each([
    ['bash', `curl ${API_URL}/v1/send \\\n  -H "Content-Type: application/json"`],
    ['ts', `await fetch('${API_URL}/v1/send', {method: 'POST'});`],
    ['python', `requests.post("${API_URL}/v1/send")`],
    ['dotenv', `API_URI=${API_URL}`],
    ['json', `{"url": "${API_URL}/mcp"}`],
    ['yaml', `API_URI: ${API_URL}`],
  ])('keep the API URL in one piece in %s', async (lang, code) => {
    const tree = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'pre',
          properties: {},
          children: [
            {
              type: 'element',
              tagName: 'code',
              properties: {className: [`language-${lang}`]},
              children: [{type: 'text', value: code}],
            },
          ],
        },
      ],
    };
    const highlight = rehypeCode.call({} as never, {
      ...rehypeCodeDefaultOptions,
      transformers: [...(rehypeCodeDefaultOptions.transformers ?? []), joinSameStyleTokens],
    }) as unknown as (tree: unknown, file: unknown) => Promise<unknown>;

    const result = ((await highlight(tree, {})) ?? tree) as Parameters<typeof texts>[0];
    const parts = texts(result);

    expect(parts.length).toBeGreaterThan(1);
    expect(parts.some(part => part.includes(API_URL))).toBe(true);
  });
});
