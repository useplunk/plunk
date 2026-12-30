import {defineConfig} from 'fumadocs-mdx/config';

import {codeOptions} from './lib/code-options';
import {remarkReplaceEnv} from './lib/remark-replace-env.mjs';

export default defineConfig({
  mdxOptions: {
    remarkPlugins: [remarkReplaceEnv],
    rehypeCodeOptions: codeOptions,
  },
});
