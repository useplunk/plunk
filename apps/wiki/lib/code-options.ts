import {rehypeCodeDefaultOptions} from 'fumadocs-core/mdx-plugins/rehype-code';

type Transformer = NonNullable<typeof rehypeCodeDefaultOptions.transformers>[number];

/**
 * The highlighter splits a URL into `https`, `:` and `//host`. Container startup replaces these URLs with a
 * plain text search over the build, which only finds them in one piece.
 */
const joinSameStyleTokens: Transformer = {
  name: 'plunk:join-same-style-tokens',
  line(line) {
    const joined: typeof line.children = [];
    for (const token of line.children) {
      const previous = joined.at(-1);
      const text = token.type === 'element' ? token.children[0] : undefined;
      const previousText = previous?.type === 'element' ? previous.children[0] : undefined;
      if (
        token.type === 'element' &&
        previous?.type === 'element' &&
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

/** How the docs highlight code. */
export const codeOptions = {
  ...rehypeCodeDefaultOptions,
  transformers: [...(rehypeCodeDefaultOptions.transformers ?? []), joinSameStyleTokens],
};
