import {visit} from 'unist-util-visit';

// Default URLs that will be replaced at container startup by sed
const API_URL = process.env.NEXT_PUBLIC_API_URI || 'https://next-api.useplunk.com';
const DASHBOARD_URL = process.env.NEXT_PUBLIC_DASHBOARD_URI || 'https://next-app.useplunk.com';

export function remarkReplaceEnv() {
  return tree => {
    visit(tree, ['code', 'inlineCode', 'text', 'link'], node => {
      if (node.value && typeof node.value === 'string') {
        node.value = node.value.replace(/\{\{API_URL\}\}/g, API_URL).replace(/\{\{DASHBOARD_URL\}\}/g, DASHBOARD_URL);
      }

      if (node.url && typeof node.url === 'string') {
        node.url = node.url.replace(/\{\{API_URL\}\}/g, API_URL).replace(/\{\{DASHBOARD_URL\}\}/g, DASHBOARD_URL);
      }
    });
  };
}

/**
 * The highlighter splits a URL into `https`, `:` and `//host`. Container startup replaces these URLs with a
 * plain text search over the build, which only finds them in one piece.
 */
export const joinSameStyleTokens = {
  name: 'plunk:join-same-style-tokens',
  line(line) {
    const joined = [];
    for (const token of line.children) {
      const previous = joined.at(-1);
      const text = token.children?.[0];
      const previousText = previous?.children?.[0];
      if (
        text?.type === 'text' &&
        previousText?.type === 'text' &&
        JSON.stringify(token.properties) === JSON.stringify(previous.properties)
      ) {
        previousText.value += text.value;
      } else {
        joined.push(token);
      }
    }
    line.children = joined;
  },
};
