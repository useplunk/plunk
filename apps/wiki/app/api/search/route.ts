import {getBreadcrumbItems} from 'fumadocs-core/breadcrumb';
import {createFromSource} from 'fumadocs-core/search/server';

import {searchTag} from '@/lib/search-tags';
import {source} from '@/lib/source';

export const {GET} = createFromSource(source, {
  // The default index plus a section tag, so the search dialog can filter by section. Breadcrumbs
  // start at the section: the default ones lead with the page tree's own name ("Docs").
  async buildIndex(page) {
    const tag = searchTag(page.slugs);
    const breadcrumbs = [
      tag.section,
      ...getBreadcrumbItems(page.url, source.getPageTree(), {includeSeparator: true, includePage: false}).map(
        item => String(item.name),
      ),
    ];

    return {
      breadcrumbs,
      id: page.url,
      url: page.url,
      title: page.data.title,
      description: page.data.description,
      structuredData: await page.data.structuredData(),
      tag: tag.value,
    };
  },
});
