import '../styles/globals.css';
import {watchTheme} from '@plunk/ui';
import React, {useEffect} from 'react';
import Head from 'next/head';
import {AppProps} from 'next/app';
import {useRouter} from 'next/router';
import {toast, Toaster} from 'sonner';
import {ogImageUrl} from '../components/Page';
import {markdownHref} from '../content/markdown-slugs';
import {generateDefaultSeo} from 'next-seo/pages';
import Script from 'next/script';
import {Funnel_Display, Funnel_Sans, JetBrains_Mono} from 'next/font/google';
import {MotionConfig, MotionGlobalConfig} from 'framer-motion';

const display = Funnel_Display({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
  weight: ['400', '500', '600', '700', '800'],
});

const body = Funnel_Sans({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
  weight: ['400', '500', '600', '700'],
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
  weight: ['400', '500'],
});

// MotionConfig's "user" drops movement but still fades. With reduced motion, everything goes straight to
// its end state; globals.css shows whatever has not been scrolled to yet.
if (typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
  MotionGlobalConfig.skipAnimations = true;
}

function App({Component, pageProps}: AppProps) {
  const router = useRouter();
  const markdownAlternate = markdownHref(router.asPath);

  useEffect(watchTheme, []);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const message = searchParams.get('message');

    if (message) {
      toast(message, {duration: 10000});
    }
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className={`${display.variable} ${body.variable} ${mono.variable}`}>
        <Head>
          <meta name="viewport" content="width=device-width, initial-scale=1.0" key={'viewport'} />
          {markdownAlternate && <link rel="alternate" type="text/markdown" href={markdownAlternate} />}
        </Head>
        <Toaster position={'top-right'} />

        <Component {...pageProps} />
      </div>
    </MotionConfig>
  );
}

export default function WithProviders(props: AppProps) {
  return (
    <>
      <Head>
        {generateDefaultSeo({
          defaultTitle: 'Plunk | The Open-Source Email Platform',
          title: 'Plunk | The Open-Source Email Platform',
          description:
            'Open-source email automation platform with workflows, segments, and developer API. Scale from 0 to millions of emails at €0.001 per email. Self-hostable and privacy-first.',
          twitter: {cardType: 'summary_large_image', handle: '@useplunk', site: '@useplunk'},
          openGraph: {
            title: 'Plunk | The Open-Source Email Platform',
            description:
              'Open-source email automation platform with workflows, segments, and developer API. Scale from 0 to millions of emails at €0.001 per email. Self-hostable and privacy-first.',
            images: [
              {
                url: ogImageUrl({title: 'The Open-Source Email Platform'}),
                width: 1200,
                height: 630,
                alt: 'Plunk',
              },
            ],
          },
        })}
      </Head>

      <Script
        defer
        src="https://analytics.driaug.com/script.js"
        data-website-id="6ed9fa6c-3a75-4926-ad4d-f607557f79f1"
        data-domains="www.useplunk.com"
      />

      <App {...props} />
    </>
  );
}
