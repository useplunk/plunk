import {motion} from 'framer-motion';
import {ArrowUpRight} from 'lucide-react';
import Link from 'next/link';
import React from 'react';

import {FeatureCTA, Page, SectionHeader} from '../../components';
import {getTool, type ToolInfo, type ToolSlug} from '../../content/tools';
import {EASE} from '../../lib/motion';

const groups: {title: string; subtitle: string; slugs: ToolSlug[]}[] = [
  {
    title: 'Check your domain',
    subtitle: 'The DNS records that decide whether your email is trusted.',
    slugs: ['spf-checker', 'dkim-checker', 'dmarc-checker', 'mx-checker'],
  },
  {
    title: 'Check a message',
    subtitle: 'Before you send it, or after it went somewhere it should not have.',
    slugs: ['email-headers', 'spam-checker', 'verify-email', 'markdown-to-email'],
  },
];

function ToolTile({tool}: {tool: ToolInfo}) {
  return (
    <Link
      href={`/tools/${tool.slug}`}
      className={
        'group flex h-full flex-col justify-between gap-10 rounded-card bg-tile p-6 transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 sm:p-7'
      }
    >
      <span className={'flex items-center justify-between'}>
        <span
          className={'flex h-10 w-10 items-center justify-center rounded-lg bg-white text-neutral-700 shadow-fragment'}
        >
          <tool.icon aria-hidden className={'h-5 w-5'} strokeWidth={1.75} />
        </span>
        <ArrowUpRight
          aria-hidden
          className={
            'h-5 w-5 text-neutral-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-neutral-900'
          }
        />
      </span>
      <span>
        <span className={'block font-display text-xl font-semibold tracking-[-0.01em] text-neutral-900'}>
          {tool.name}
        </span>
        <span className={'mt-1.5 block text-neutral-600'}>{tool.description}</span>
      </span>
    </Link>
  );
}

export default function ToolsIndex() {

  return (
    <Page
      path={'/tools'}
      title={'Free Email Tools | SPF, DMARC, DKIM, MX Checker & More | Plunk'}
      description={
        'Free email tools: email validator, SPF, DKIM, DMARC and MX checkers, headers analyzer, spam checker and Markdown to email HTML. No sign-up required.'
      }
      image={{title: 'Free Email Developer Tools', tag: 'Tool', alt: 'Plunk Email Tools'}}
    >
      <section className={'mx-auto max-w-[88rem] px-6 pb-8 pt-14 sm:px-10 sm:pt-20'}>
        <motion.div
          initial={{opacity: 0, y: 12}}
          animate={{opacity: 1, y: 0}}
          transition={{duration: 0.6, ease: EASE}}
          className={'mx-auto max-w-3xl text-center'}
        >
          <h1
            className={
              'font-display text-h2 font-extrabold tracking-[-0.03em] text-balance text-neutral-900 sm:text-[clamp(2.5rem,5vw,4rem)] sm:leading-[1.02]'
            }
          >
            Free email tools
          </h1>
          <p className={'mx-auto mt-5 max-w-[52ch] text-lead text-neutral-600'}>
            Check SPF, DKIM, DMARC and MX records, read email headers, test for spam and verify addresses. No
            sign-up, no limits.
          </p>
        </motion.div>
      </section>

      {groups.map(group => (
        <section key={group.title} className={'mx-auto max-w-[88rem] px-6 py-12 sm:px-10 sm:py-16'}>
          <SectionHeader title={group.title} subtitle={group.subtitle} />
          <ul className={'mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4'}>
            {group.slugs.map((slug, i) => {
              const tool = getTool(slug);
              return (
                <motion.li
                  key={slug}
                  initial={{opacity: 0, y: 10}}
                  whileInView={{opacity: 1, y: 0}}
                  viewport={{once: true, margin: '-10%'}}
                  transition={{duration: 0.45, delay: i * 0.06, ease: EASE}}
                >
                  <ToolTile tool={tool} />
                </motion.li>
              );
            })}
          </ul>
        </section>
      ))}

      <FeatureCTA
        title={'When the records check out, send with Plunk.'}
        body={'Plunk sets up SPF and DKIM with you and tracks your sending reputation from the first email.'}
      />
    </Page>
  );
}
