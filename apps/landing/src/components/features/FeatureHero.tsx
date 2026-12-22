import {motion} from 'framer-motion';
import Link from 'next/link';
import React from 'react';
import {ArrowRight} from 'lucide-react';

import {SIGNUP_HREF, SIGNUP_LABEL} from '../../lib/constants';

/**
 * The top of every feature page, laid out like the homepage hero: the copy
 * first, then one wide picture on the tile surface the bento below uses, so
 * the first picture is as composed as the ones under it. The picture owns its
 * height and crop; the stage only gives it the ground and the rounded edge.
 */
export function FeatureHero({
  title,
  subtitle,
  docsHref,
  docsLabel = 'Read the docs',
  artifact,
}: {
  title: React.ReactNode;
  subtitle: string;
  docsHref: string;
  docsLabel?: string;
  artifact?: React.ReactNode;
}) {
  return (
    <section>
      <div className={'mx-auto max-w-[88rem] px-6 pb-16 pt-20 sm:px-10 sm:pb-24 sm:pt-28'}>
        <div className={'hero-enter max-w-4xl'}>
          <h1 className={'font-display text-hero font-extrabold tracking-[-0.035em] text-balance text-neutral-900'}>
            {title}
          </h1>
          <p className={'mt-6 max-w-[55ch] text-lead text-neutral-600'}>{subtitle}</p>

          <div className={'mt-10 flex flex-wrap gap-3'}>
            <motion.a
              whileHover={{scale: 1.015}}
              whileTap={{scale: 0.985}}
              href={SIGNUP_HREF}
              className={
                'group inline-flex items-center gap-2 rounded-full bg-neutral-900 px-7 py-3.5 text-base font-semibold text-white transition hover:bg-neutral-800'
              }
            >
              {SIGNUP_LABEL}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </motion.a>
            <Link
              href={docsHref}
              {...(/^https?:/.test(docsHref) && {target: '_blank', rel: 'noopener noreferrer'})}
              className={
                'inline-flex items-center gap-2 rounded-full border border-neutral-300 bg-white px-7 py-3.5 text-base font-semibold text-neutral-900 transition hover:border-neutral-900'
              }
            >
              {docsLabel}
            </Link>
          </div>
        </div>

        {artifact && (
          // Mock UI with made-up data stays out of search snippets.
          <div
            className={'hero-enter relative mt-14 overflow-hidden rounded-card bg-tile sm:mt-16'}
            style={{animationDelay: '0.15s'}}
            data-nosnippet
          >
            {artifact}
          </div>
        )}
      </div>
    </section>
  );
}
