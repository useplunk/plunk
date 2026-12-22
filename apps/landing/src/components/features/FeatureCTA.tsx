import {motion} from 'framer-motion';
import Link from 'next/link';
import React from 'react';
import {ArrowRight, Globe, ReceiptEuro} from 'lucide-react';

import {SIGNUP_HREF, SIGNUP_LABEL} from '../../lib/constants';
import {SnippetRow, StatusPill, UICard} from '../snippets/fragments';
import {EASE} from '../../lib/motion';

/**
 * The closing call to action on every page: one large tile in the same
 * material as the snippet graphics, inset in the page, with the black button
 * as the only dark element.
 *
 * Centred and stacked rather than heading-left, copy-right. Titles here run
 * from three words to twelve and bodies from one line to three, and the
 * split layout aligned their bottom edges, so every page got a different
 * gap under the heading. Stacked, any length lands on the same axis.
 *
 * The primary label is fixed at "Start for free" rather than exposed as a prop,
 * so the main door has one name across the site.
 *
 * Under the buttons sits what they lead to: the first email a product sends,
 * rising out of the tile's bottom edge, with the domain it went out on and what
 * it cost straddling its sides from lg. The same picture on every page, so it
 * says nothing page-specific; the copy above it does that.
 */
export function FeatureCTA({
  title,
  body = 'Every feature and unlimited contacts, at €0.001 per email. No credit card needed to start.',
  secondary,
}: {
  title: React.ReactNode;
  /** Defaults to a short pricing pitch. Tool pages say what Plunk does for that check. */
  body?: React.ReactNode;
  /** Defaults to pricing. Pages whose natural next step is docs override it. */
  secondary?: {href: string; label: string; external?: boolean};
}) {
  const second = secondary ?? {href: '/pricing', label: 'View pricing'};

  return (
    <section className={'mx-auto max-w-[88rem] px-6 pb-16 pt-8 sm:px-10 sm:pb-24'}>
      <motion.div
        initial={{opacity: 0, y: 16}}
        whileInView={{opacity: 1, y: 0}}
        viewport={{once: true, margin: '-10%'}}
        transition={{duration: 0.6, ease: EASE}}
        className={
          'flex flex-col items-center overflow-hidden rounded-card bg-tile px-6 pt-16 text-center sm:px-14 sm:pt-24'
        }
      >
        <h2
          className={
            'max-w-[22ch] font-display text-h2 font-extrabold leading-[1.05] tracking-[-0.03em] text-balance text-neutral-900'
          }
        >
          {title}
        </h2>

        <p className={'mt-5 max-w-[48ch] text-lead text-pretty text-neutral-600'}>{body}</p>

        <div className={'mt-10 flex flex-wrap justify-center gap-3'}>
          <motion.a
            whileHover={{scale: 1.015}}
            whileTap={{scale: 0.985}}
            href={SIGNUP_HREF}
            className={
              'group inline-flex items-center gap-2 rounded-full bg-neutral-900 px-7 py-3.5 text-ui font-semibold text-white transition hover:bg-neutral-800'
            }
          >
            {SIGNUP_LABEL}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </motion.a>
          <Link
            href={second.href}
            {...(second.external ? {target: '_blank', rel: 'noopener noreferrer'} : {})}
            className={
              'inline-flex items-center gap-2 rounded-full border border-neutral-300 bg-white px-7 py-3.5 text-ui font-semibold text-neutral-900 transition hover:border-neutral-900'
            }
          >
            {second.label}
          </Link>
        </div>

        <FirstEmail />
      </motion.div>
    </section>
  );
}

/**
 * The welcome email, running off the tile's bottom edge so it reads as arriving
 * rather than framed: the card is taller than its window and fades out over the
 * placeholder lines under the button, so only filler is cropped, and the tile's `overflow-hidden` does the crop. The mask sits
 * on the card alone so the two side cards stay solid.
 */
function FirstEmail() {
  return (
    <div aria-hidden className={'relative mt-14 h-[17.5rem] w-full max-w-sm text-left sm:mt-16 sm:max-w-md'}>
      <div
        className={
          'always-light rounded-t-xl border border-b-0 border-neutral-200 bg-white px-6 pb-10 pt-5 shadow-lg [mask-image:linear-gradient(to_bottom,#000_72%,transparent_94%)]'
        }
      >
        <div className={'flex items-center gap-3 border-b border-neutral-100 pb-4'}>
          <span
            className={
              'flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-neutral-900 text-label font-semibold text-white'
            }
          >
            A
          </span>
          <div className={'min-w-0 flex-1'}>
            <p className={'truncate text-ui font-semibold text-neutral-900'}>Acme</p>
            <p className={'truncate text-label text-neutral-500'}>to ana@example.com</p>
          </div>
          <span className={'flex-shrink-0 text-label text-neutral-500'}>Just now</span>
        </div>
        <p className={'mt-4 font-display text-lead font-bold text-neutral-900'}>Welcome to Acme</p>
        <p className={'mt-2 text-ui text-neutral-700'}>Hi Ana, thanks for signing up.</p>
        <p className={'mt-2 text-ui text-neutral-700'}>Here are three things to try in your first week.</p>
        <span className={'mt-5 inline-block rounded-lg bg-neutral-900 px-4 py-2.5 text-ui font-semibold text-white'}>
          Open your dashboard
        </span>
        <span className={'mt-7 block h-2 w-4/5 rounded-full bg-neutral-100'} />
        <span className={'mt-3 block h-2 w-3/5 rounded-full bg-neutral-100'} />
      </div>

      <UICard className={'absolute right-full top-6 hidden w-60 translate-x-4 px-4 py-3 lg:block'}>
        <SnippetRow
          icon={Globe}
          label={'Domain'}
          title={'acme.com'}
          trailing={<StatusPill tone={'ok'}>Verified</StatusPill>}
        />
      </UICard>
      <UICard className={'absolute left-full top-24 hidden w-52 -translate-x-4 px-4 py-3 lg:block'}>
        <SnippetRow icon={ReceiptEuro} label={'This email'} title={'€0.001'} />
      </UICard>
    </div>
  );
}
