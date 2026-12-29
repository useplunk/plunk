import {rehypeCodeDefaultOptions} from 'fumadocs-core/mdx-plugins/rehype-code';
import {defineConfig} from 'fumadocs-mdx/config';

import {joinSameStyleTokens, remarkReplaceEnv} from './lib/remark-replace-env.mjs';

export default defineConfig({
  mdxOptions: {
    remarkPlugins: [remarkReplaceEnv],
    rehypeCodeOptions: {
      ...rehypeCodeDefaultOptions,
      transformers: [...(rehypeCodeDefaultOptions.transformers ?? []), joinSameStyleTokens],
    },
  },
});
