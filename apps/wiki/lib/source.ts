import {loader} from 'fumadocs-core/source';
import {icons} from 'lucide-react';
import {createElement} from 'react';

import {docs} from 'collections/server';
import {openapi} from '@/lib/openapi';

export const source = loader({
  baseUrl: '/',
  source: docs.toFumadocsSource(),
  plugins: [openapi.loaderPlugin()],
  icon(icon) {
    if (icon && icon in icons) return createElement(icons[icon as keyof typeof icons]);
  },
  pageTree: {
    transformers: [
      {
        // Page icons stay in frontmatter for cards on the home page; the sidebar lists text only,
        // so section headers carry the structure. Root folders keep theirs for the section tabs.
        file(node) {
          return {...node, icon: undefined};
        },
      },
    ],
  },
});
