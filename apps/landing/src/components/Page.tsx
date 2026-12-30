import {BreadcrumbJsonLd} from 'next-seo';
import {generateNextSeo} from 'next-seo/pages';
import Head from 'next/head';
import React from 'react';

import {SITE_URL} from '../lib/constants';

import {Footer} from './Footer';
import {Navbar} from './Navbar';

export interface PageSeoProps {
  /** The page's path on the site, e.g. `/features/smtp`; '' for the homepage. */
  path: string;
  title: string;
  description: string;
  /** Where the social preview words it differently from the search result. */
  og?: {title?: string; description?: string};
  /** The social card rendered by /api/og. */
  image?: {title: string; tag?: string; description?: string; alt: string};
  /** The section the page sits under, for the breadcrumb Home › section › page. */
  breadcrumb?: {section: {name: string; path: string}; name: string};
  article?: {publishedTime: string; modifiedTime: string};
  noindex?: boolean;
}

export const siteUrl = (path: string) => `${SITE_URL}${path}`;

export function ogImageUrl({title, tag, description}: Omit<NonNullable<PageSeoProps['image']>, 'alt'>) {
  const params = new URLSearchParams({title});
  if (description) params.set('description', description);
  if (tag) params.set('tag', tag);
  return siteUrl(`/api/og?${params}`);
}

export function PageSeo({path, title, description, og, image, breadcrumb, article, noindex}: PageSeoProps) {
  if (noindex) return <Head>{generateNextSeo({title, noindex: true})}</Head>;

  const url = siteUrl(path);
  return (
    <>
      <Head>
        {generateNextSeo({
          title,
          description,
          canonical: url,
          openGraph: {
            url,
            title: og?.title ?? title,
            description: og?.description ?? description,
            ...(article && {type: 'article', article: {...article, authors: ['Plunk']}}),
            ...(image && {images: [{url: ogImageUrl(image), alt: image.alt, width: 1200, height: 630}]}),
          },
        })}
      </Head>
      {breadcrumb && (
        <BreadcrumbJsonLd
          items={[
            {name: 'Home', item: SITE_URL},
            {name: breadcrumb.section.name, item: siteUrl(breadcrumb.section.path)},
            {name: breadcrumb.name, item: url},
          ]}
        />
      )}
    </>
  );
}

/** Every marketing page: its search and social metadata, then the navbar, the page and the footer. */
export function Page({children, ...seo}: PageSeoProps & {children: React.ReactNode}) {
  return (
    <>
      <PageSeo {...seo} />
      <Navbar />
      <main className={'text-neutral-800'}>{children}</main>
      <Footer />
    </>
  );
}
