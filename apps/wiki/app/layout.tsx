import './global.css';
import {themeScript} from '@plunk/ui/theme-script';
import {DocsLayout} from 'fumadocs-ui/layouts/notebook';
import {RootProvider} from 'fumadocs-ui/provider/next';
import type {Metadata} from 'next';
import {Funnel_Display, Funnel_Sans, JetBrains_Mono} from 'next/font/google';
import Script from 'next/script';
import type {ReactNode} from 'react';

import {Header} from '@/components/layout/header';
import {SidebarFooter} from '@/components/layout/sidebar-footer';
import {ThemeWatcher} from '@/components/layout/theme-watcher';
import {baseOptions} from '@/lib/layout.shared';
import {SEARCH_TAGS} from '@/lib/search-tags';
import {source} from '@/lib/source';

// The landing site's faces. next/font self-hosts them at build time, so readers' browsers never contact Google.
const display = Funnel_Display({subsets: ['latin'], variable: '--font-heading', display: 'swap', weight: ['600', '700', '800']});
const body = Funnel_Sans({subsets: ['latin'], variable: '--font-body', display: 'swap', weight: ['400', '500', '600']});
const mono = JetBrains_Mono({subsets: ['latin'], variable: '--font-code', display: 'swap', weight: ['400', '500']});

const description =
  'Documentation for Plunk, the open-source email platform: send transactional email, run campaigns and automate with workflows.';

export const metadata: Metadata = {
  metadataBase: new URL('https://docs.useplunk.com'),
  title: {default: 'Plunk Documentation', template: '%s | Plunk Docs'},
  description,
  openGraph: {
    type: 'website',
    siteName: 'Plunk Documentation',
    title: 'Plunk Documentation',
    description,
    images: ['/api/og?title=Documentation'],
  },
  twitter: {card: 'summary_large_image', site: '@useplunk'},
};

export default function Layout({children}: {children: ReactNode}) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <link rel="icon" type="image/svg+xml" href="/favicon/favicon.svg" />
        <link rel="icon" type="image/png" href="/favicon/favicon-32x32.png" sizes="32x32" />
        <link rel="icon" type="image/png" href="/favicon/favicon-16x16.png" sizes="16x16" />
        <link rel="shortcut icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" sizes="180x180" href="/favicon/apple-touch-icon.png" />
        <link rel="mask-icon" href="/favicon/safari-pinned-tab.svg" color="#171717" />
        <meta name="apple-mobile-web-app-title" content="Plunk" />
        <meta name="application-name" content="Plunk" />
        <meta name="theme-color" content="#ffffff" data-light="#ffffff" data-dark="#171717" suppressHydrationWarning />
        <link rel="manifest" href="/favicon/site.webmanifest" />
        <script dangerouslySetInnerHTML={{__html: themeScript()}} />
      </head>
      <Script
        defer
        src="https://analytics.driaug.com/script.js"
        data-website-id="ba0b7094-e693-492e-902a-c62aab868715"
        data-domains="docs.useplunk.com"
      />
      <body className="flex min-h-screen flex-col antialiased" suppressHydrationWarning>
        <ThemeWatcher />
        {/* Fumadocs' own theming remembers the choice per site; ours is shared with the site and the dashboard. */}
        <RootProvider theme={{enabled: false}} search={{options: {tags: SEARCH_TAGS, allowClear: true}}}>
          <DocsLayout
            {...baseOptions()}
            tree={source.getPageTree()}
            tabMode="navbar"
            nav={{mode: 'top'}}
            sidebar={{footer: <SidebarFooter />, collapsible: false}}
            slots={{header: Header}}
          >
            {children}
          </DocsLayout>
        </RootProvider>
      </body>
    </html>
  );
}
