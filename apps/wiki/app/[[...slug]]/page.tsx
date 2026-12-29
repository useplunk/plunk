import {createRelativeLink} from 'fumadocs-ui/mdx';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from 'fumadocs-ui/layouts/notebook/page';
import {notFound} from 'next/navigation';

import {DocsHome} from '@/components/home/docs-home';
import {PageMeta} from '@/components/layout/page-meta';
import {REPO_URL} from '@/lib/layout.shared';
import {source} from '@/lib/source';
import {getMDXComponents} from '@/mdx-components';

export const dynamic = 'force-dynamic';

export default async function Page(props: {params: Promise<{slug?: string[]}>}) {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  if (page.url === '/') {
    return (
      <DocsPage full toc={[]} breadcrumb={{enabled: false}} footer={{enabled: false}}>
        <DocsHome />
      </DocsPage>
    );
  }

  const {body: MDXContent, toc} = await page.data.load();
  const markdownUrl = `/llms.mdx${page.url}`;
  const githubUrl = `${REPO_URL}/blob/next/apps/wiki/content/docs/${page.path}`;

  return (
    <DocsPage
      toc={toc}
      full={page.data.full}
      breadcrumb={{enabled: false}}
      tableOfContent={{style: 'clerk'}}
      tableOfContentPopover={{style: 'clerk'}}
    >
      <div className="flex flex-col gap-x-8 gap-y-5 border-b border-hairline pb-8 md:flex-row md:items-start">
        <div className="min-w-0 flex-1">
          <DocsTitle className="docs-title">{page.data.title}</DocsTitle>
          {page.data.description && (
            <DocsDescription className="docs-description mt-3 mb-0">{page.data.description}</DocsDescription>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2 md:pt-1.5">
          <MarkdownCopyButton markdownUrl={markdownUrl} className="page-action" />
          <ViewOptionsPopover markdownUrl={markdownUrl} githubUrl={githubUrl} className="page-action" />
        </div>
      </div>

      <DocsBody>
        <MDXContent components={getMDXComponents({a: createRelativeLink(source, page)}, page)} />
      </DocsBody>

      {/* The last-modified plugin only runs with git history (see source.config.ts), so Docker builds
          generate types without this field. */}
      <PageMeta lastModified={(page.data as {lastModified?: Date}).lastModified} editUrl={githubUrl} />
    </DocsPage>
  );
}

export function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata(props: {params: Promise<{slug?: string[]}>}) {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const ogUrl = new URL('https://docs.useplunk.com/api/og');
  ogUrl.searchParams.set('title', page.data.title);
  if (page.data.description) {
    ogUrl.searchParams.set('description', page.data.description);
  }

  return {
    title: page.url === '/' ? {absolute: 'Plunk Documentation'} : page.data.title,
    description: page.data.description,
    alternates: {
      canonical: page.url,
      types: {
        'text/markdown': `${page.url}.md`,
      },
    },
    openGraph: {
      images: [{url: ogUrl.toString(), width: 1200, height: 630}],
    },
    twitter: {
      card: 'summary_large_image',
      images: [ogUrl.toString()],
    },
  };
}
