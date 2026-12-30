import {ThemeSwitch} from '@plunk/ui';
import Image from 'next/image';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {Fragment} from 'react';

import {getComparison} from '../../content/comparisons';
import {FEATURES, featureHref} from '../../content/features';
import {markdownHref} from '../../content/markdown-slugs';
import {getTool} from '../../content/tools';
import {WIKI_URI} from '../../lib/constants';
import logo from '../../../public/assets/logo.svg';

interface FooterLink {
  href: string;
  label: string;
  external?: boolean;
}

/** Each column is one or more titled lists, stacked. */
const COLUMNS: {title: string; links: FooterLink[]}[][] = [
  [
    {
      title: 'Product',
      links: [
        {href: '/pricing', label: 'Pricing'},
        {href: '/aws-ses', label: 'Amazon SES dashboard'},
        {href: '/eu', label: 'EU hosting & GDPR'},
        {href: '/open-source-email-platform', label: 'Open source'},
        {href: '/changelog', label: 'Changelog'},
        {href: WIKI_URI, label: 'Documentation', external: true},
        {href: '/guides', label: 'Guides'},
        {href: '/send-email', label: 'Code examples'},
        {href: '/tools', label: 'Tools'},
        {href: '/made-by-humans', label: 'Made by humans'},
      ],
    },
    {
      title: 'Checkers',
      links: (['spf-checker', 'dmarc-checker', 'dkim-checker'] as const).map(slug => ({
        href: `/tools/${slug}`,
        label: getTool(slug).name,
      })),
    },
  ],
  [{title: 'Features', links: FEATURES.map(feature => ({href: featureHref(feature), label: feature.title}))}],
  [
    {
      title: 'Compare',
      links: [
        {href: '/vs', label: 'All comparisons'},
        ...['resend', 'sendgrid', 'mailgun', 'customerio', 'mailchimp', 'brevo'].map(slug => ({
          href: `/vs/${slug}`,
          label: `vs ${getComparison(slug)!.name}`,
        })),
      ],
    },
  ],
  [
    {
      title: 'Community',
      links: [
        {href: '/discord', label: 'Discord'},
        {href: 'https://github.com/useplunk', label: 'GitHub', external: true},
        {href: 'https://status.useplunk.com', label: 'Status', external: true},
      ],
    },
    {
      title: 'Legal',
      links: [
        {href: '/privacy', label: 'Privacy'},
        {href: '/terms', label: 'Terms'},
        {href: '/dpa', label: 'DPA'},
      ],
    },
  ],
  [
    {
      title: 'Guides',
      links: [
        {href: '/guides/email-deliverability', label: 'Email deliverability'},
        {href: '/guides/transactional-vs-marketing-email', label: 'Transactional vs marketing'},
        {href: '/guides/what-is-dkim', label: 'What is DKIM?'},
        {href: '/guides/what-is-spf', label: 'What is SPF?'},
        {href: '/guides/what-is-dmarc', label: 'What is DMARC?'},
        {href: '/guides/email-open-rate', label: 'Email open rates'},
        {href: '/guides/email-bounce-rate', label: 'Email bounce rates'},
      ],
    },
  ],
];

export default function Footer() {
  const router = useRouter();
  const mdHref = markdownHref(router.asPath);
  return (
    <>
      <footer className={'border-t border-neutral-200 bg-white'}>
        <div className="mx-auto max-w-[88rem] px-6 py-20 sm:px-10">
          <div className="grid gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-3">
              <div className={'relative h-8 w-8'}>
                <Image src={logo} alt={'Plunk logo'} fill className={'object-contain dark:invert'} />
              </div>
              <p className="text-ui leading-relaxed text-neutral-600">
                Open-source email platform for transactional, marketing, and automation. EU-hosted, GDPR compliant.
              </p>
              <div className="flex items-center gap-4">
                <Link
                  href="https://x.com/useplunk"
                  target={'_blank'}
                  className="text-neutral-500 transition hover:text-neutral-900"
                >
                  <span className="sr-only">X</span>
                  {/* The X mark fills its box edge to edge; 18px matches the 20px GitHub and Discord marks optically. */}
                  <svg className="h-[18px] w-[18px]" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" />
                  </svg>
                </Link>

                <Link
                  href="https://github.com/useplunk"
                  target={'_blank'}
                  className="text-neutral-500 transition hover:text-neutral-900"
                >
                  <span className="sr-only">GitHub</span>
                  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fillRule="evenodd"
                      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                      clipRule="evenodd"
                    />
                  </svg>
                </Link>

                <Link href="/discord" target={'_blank'} className="text-neutral-500 transition hover:text-neutral-900">
                  <span className="sr-only">Discord</span>
                  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
                  </svg>
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 lg:col-span-9 lg:grid-cols-5">
              {COLUMNS.map((column, i) => (
                <div key={i}>
                  {column.map((section, j) => (
                    <Fragment key={section.title}>
                      <h3
                        style={{fontFamily: 'var(--font-mono)'}}
                        className={`${j > 0 ? 'mt-8 ' : ''}text-label font-semibold text-neutral-500`}
                      >
                        {section.title}
                      </h3>
                      <ul role="list" className="mt-6 space-y-4">
                        {section.links.map(link => (
                          <li key={link.href}>
                            <Link
                              href={link.href}
                              target={link.external ? '_blank' : undefined}
                              className="text-ui text-neutral-600 transition hover:text-neutral-900"
                            >
                              {link.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </Fragment>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-16 flex flex-col gap-2 border-t border-neutral-200 pt-8 sm:flex-row sm:items-center sm:justify-between">
            <div className="-my-[4.5px] flex items-center gap-4">
              <p className="text-ui text-neutral-500">&copy; {new Date().getFullYear()} Plunk. All rights reserved.</p>
              <ThemeSwitch />
            </div>
            {mdHref && (
              <p style={{fontFamily: 'var(--font-mono)'}} className="text-[11px] text-neutral-500">
                Reading this with electronic eyes? This page has a{' '}
                <a href={mdHref} className="text-neutral-500 underline decoration-dotted underline-offset-2 transition hover:text-neutral-900">
                  <code>.md</code>
                </a>{' '}
                Markdown cut.
              </p>
            )}
          </div>
        </div>
      </footer>
    </>
  );
}
