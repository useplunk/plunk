'use client';

import {ThemeSwitch} from '@plunk/ui/theme-switch';
import {usePathname} from 'fumadocs-core/framework';
import Link from 'fumadocs-core/link';
import {useNotebookLayout} from 'fumadocs-ui/layouts/notebook';
import {useTreePath} from 'fumadocs-ui/contexts/tree';
import {isLayoutTabActive} from 'fumadocs-ui/layouts/shared';
import {Menu} from 'lucide-react';
import type {ComponentProps} from 'react';

import {GitHubMark} from '@/components/layout/github-mark';
import {Logo} from '@/components/layout/logo';
import {cn} from '@/lib/cn';
import {REPO_URL} from '@/lib/layout.shared';

/**
 * The docs masthead, drawn like the landing site's nav: logo, search, the GitHub mark and the
 * one black pill. The section tabs sit on a second row so the reader always sees which part of
 * the docs they are in. Below `lg` the tabs move into the sidebar's dropdown.
 */
export function Header(props: ComponentProps<'header'>) {
  const {slots, props: layout} = useNotebookLayout();
  const pathname = usePathname();
  const treePath = useTreePath();
  const tabs = layout.tabs;
  const activeIndex = tabs.findLastIndex(tab => isLayoutTabActive(tab, treePath, pathname));

  return (
    <header
      id="nd-subnav"
      {...props}
      className={cn(
        // The header sits in the layout's centred grid area; the pseudo-elements carry its ground and
        // bottom rule out to the viewport edges (the layout clips horizontal overflow).
        'sticky top-(--fd-docs-row-1) z-30 flex flex-col [grid-area:header]',
        'before:absolute before:inset-y-0 before:-inset-x-[100vw] before:-z-10 before:bg-white/90 before:backdrop-blur-md',
        'after:absolute after:bottom-0 after:-inset-x-[100vw] after:h-px after:bg-hairline',
        'layout:[--fd-header-height:--spacing(14)] lg:layout:[--fd-header-height:--spacing(25)]',
        props.className,
      )}
    >
      <div className="flex h-14 items-center gap-4 px-4 md:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 rounded-md" aria-label="Plunk documentation home">
          <Logo className="size-7" />
          <span className="font-display text-[17px] font-bold tracking-[-0.02em] text-ink">Plunk</span>
          <span className="text-[15px] font-medium text-slate-text">Docs</span>
        </Link>

        <div className="flex flex-1 justify-center max-md:hidden">
          {slots.searchTrigger && (
            <slots.searchTrigger.full
              hideIfDisabled
              className="h-9 w-full max-w-md rounded-full border-hairline bg-tile/60 ps-3.5 text-[14px] text-slate-text transition-colors hover:bg-tile"
            />
          )}
        </div>

        <div className="ms-auto flex items-center gap-5 max-md:hidden">
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Plunk on GitHub, 5,000+ stars"
            className="inline-flex items-center gap-2 text-[14px] font-medium text-graphite transition-colors hover:text-ink"
          >
            <GitHubMark className="size-4" />
            <span className="tabular-nums">5k</span>
          </a>
          <ThemeSwitch />
          <a
            href={process.env.NEXT_PUBLIC_DASHBOARD_URI || 'https://next-app.useplunk.com'}
            className="rounded-full bg-ink px-4 py-1.5 text-[14px] font-semibold text-white transition-colors hover:bg-neutral-800"
          >
            Dashboard
          </a>
        </div>

        <div className="ms-auto flex items-center gap-1 md:hidden">
          {slots.searchTrigger && <slots.searchTrigger.sm hideIfDisabled className="p-2 text-graphite" />}
          {slots.sidebar && (
            <slots.sidebar.trigger
              aria-label="Open navigation"
              className="-me-1.5 inline-flex size-9 items-center justify-center rounded-lg text-graphite hover:bg-tile"
            >
              <Menu className="size-5" />
            </slots.sidebar.trigger>
          )}
        </div>
      </div>

      {tabs.length > 0 && (
        <nav aria-label="Documentation sections" className="relative z-10 flex h-11 items-stretch gap-7 px-6 max-lg:hidden">
          {tabs.map((tab, i) => {
            const active = i === activeIndex;
            const last = i === tabs.length - 1;
            return (
              <Link
                key={tab.url}
                href={tab.url}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  // Self-hosting is the last root folder: it sits apart, to the right, so the
                  // hosted product's sections read first.
                  '-mb-px inline-flex items-center border-b-2 text-[14px] font-medium whitespace-nowrap transition-colors',
                  last && tabs.length > 1 && 'ms-auto',
                  active ? 'border-ink text-ink' : 'border-transparent text-slate-text hover:text-ink',
                )}
              >
                {tab.title}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
