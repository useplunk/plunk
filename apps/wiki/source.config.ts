import {execSync} from 'node:child_process';

import {defineConfig, defineDocs} from 'fumadocs-mdx/config';
import lastModified from 'fumadocs-mdx/plugins/last-modified';

import {remarkReplaceEnv} from './lib/remark-replace-env.mjs';

export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
});

// "Updated <date>" comes from git history. Docker builds copy the sources without .git (and the image
// may have no git binary), so the plugin only runs where there is history to read.
function hasGitHistory() {
  try {
    execSync('git rev-parse --is-inside-work-tree', {stdio: 'ignore'});
    return true;
  } catch {
    return false;
  }
}

export default defineConfig({
  plugins: hasGitHistory() ? [lastModified()] : [],
  mdxOptions: {
    remarkPlugins: [remarkReplaceEnv],
  },
});
