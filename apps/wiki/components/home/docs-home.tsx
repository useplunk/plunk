import type * as PageTree from 'fumadocs-core/page-tree';
import Link from 'fumadocs-core/link';
import {ArrowRight} from 'lucide-react';

import {SendFragment} from '@/components/home/send-fragment';
import {source} from '@/lib/source';

interface Group {
  title: string;
  href?: string;
  pages: PageTree.Item[];
  more?: {href: string; count: number};
}

/** How many pages a group outside the main docs shows before linking to its section. */
const PREVIEW_LIMIT = 4;

/**
 * Builds the home index from the page tree, so it always matches the sidebar: the main docs split
 * at their separators, the other sections (recipes, API, self-hosting) become one group each.
 */
function buildGroups(tree: PageTree.Root): Group[] {
  const groups: Group[] = [];

  for (const node of tree.children) {
    if (node.type !== 'folder') continue;
    const pages = node.children.filter((child): child is PageTree.Item => child.type === 'page');

    // The main docs (the section holding the home page) split into their topic groups.
    if (node.index?.url === '/' || pages.some(page => page.url === '/')) {
      let current: Group = {title: 'Get started', pages: []};
      for (const child of node.children) {
        if (child.type === 'separator') {
          if (current.pages.length > 0) groups.push(current);
          current = {title: String(child.name ?? ''), pages: []};
        } else if (child.type === 'page' && child.url !== '/') {
          current.pages.push(child);
        }
      }
      if (current.pages.length > 0) groups.push(current);
      continue;
    }

    const href = node.index?.url ?? pages[0]?.url;
    const listed = pages.filter(page => page.url !== href);
    groups.push({
      title: String(node.name),
      href,
      pages: listed.slice(0, PREVIEW_LIMIT),
      more: listed.length > PREVIEW_LIMIT && href ? {href, count: listed.length - PREVIEW_LIMIT} : undefined,
    });
  }

  return groups;
}

export function DocsHome() {
  const groups = buildGroups(source.getPageTree());

  return (
    <div className="not-prose mx-auto w-full max-w-[68rem] pb-16">
      <section className="relative isolate grid grid-cols-1 items-center gap-x-14 gap-y-12 pt-6 pb-16 md:pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:pb-20">
        <div
          aria-hidden
          className="home-grid pointer-events-none absolute -inset-x-10 -top-16 bottom-0 -z-10"
        />
        <div>
          <h1 className="font-display text-[clamp(2.5rem,4.6vw,3.75rem)] leading-[1] font-extrabold tracking-[-0.035em] text-balance text-ink">
            Plunk documentation
          </h1>
          <p className="mt-5 max-w-[34rem] text-[1.1875rem] leading-[1.55] text-pretty text-graphite">
            Send transactional email from your code, run campaigns, and automate both with workflows. Start with the
            quickstart, or go straight to the API.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/quickstart"
              className="group inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-neutral-800"
            >
              Quickstart
              <ArrowRight
                className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5"
                aria-hidden
              />
            </Link>
            <Link
              href="/api-reference"
              className="inline-flex items-center rounded-full border border-rule-strong bg-white px-5 py-2.5 text-[15px] font-semibold text-ink transition-colors hover:border-ink"
            >
              API reference
            </Link>
          </div>
        </div>
        <SendFragment />
      </section>

      <nav aria-label="All documentation" className="grid gap-x-10 gap-y-11 border-t border-hairline pt-12 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map(group => (
          <section key={group.title} aria-labelledby={`home-${group.title}`}>
            <h2 id={`home-${group.title}`} className="font-display text-[15px] font-bold tracking-[-0.01em] text-ink">
              {group.href ? (
                <Link href={group.href} className="transition-colors hover:text-graphite">
                  {group.title}
                </Link>
              ) : (
                group.title
              )}
            </h2>
            <ul className="mt-3 border-t border-hairline">
              {group.pages.map(page => (
                <li key={page.url} className="border-b border-hairline">
                  <Link
                    href={page.url}
                    className="group flex items-center justify-between gap-3 py-2.5 text-[15px] text-graphite transition-colors hover:text-ink"
                  >
                    <span className="truncate">{page.name}</span>
                    <ArrowRight
                      className="size-3.5 shrink-0 -translate-x-1 text-ink opacity-0 transition duration-200 ease-out group-hover:translate-x-0 group-hover:opacity-100"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
              {group.more && (
                <li>
                  <Link
                    href={group.more.href}
                    className="inline-flex py-2.5 text-[14px] font-medium text-slate-text transition-colors hover:text-ink"
                  >
                    {group.more.count} more
                  </Link>
                </li>
              )}
            </ul>
          </section>
        ))}
      </nav>
    </div>
  );
}
