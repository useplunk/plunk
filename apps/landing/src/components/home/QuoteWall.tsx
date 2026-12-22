import {motion} from 'framer-motion';
import Image, {type StaticImageData} from 'next/image';
import React from 'react';
import {EASE} from '../../lib/motion';

/**
 * The testimonials in two weights:
 * - `story`: one customer's switch, centred as a pull quote at the h3 step:
 *   at h2 its four sentences ran five heavy lines and were hard to read. Left-aligned
 *   on phones, where centred it ran nine lines with ragged starts. `highlight` (a
 *   sentence copied exactly from the quote) is set in full ink and the rest
 *   in grey, so a skimmer gets the point without the words being edited.
 * - `quotes`: the short ones as an even grid under hairlines, all at one
 *   weight. Keep it at six so it fills three columns and two with no orphan.
 */

export interface Quote {
  testimonial: string;
  author: string;
  role: string;
  image: StaticImageData;
  /** Part of `testimonial`, word for word, to set in full ink. */
  highlight?: string;
}

const reveal = (i: number) => ({
  initial: {opacity: 0, y: 12},
  whileInView: {opacity: 1, y: 0},
  viewport: {once: true, margin: '-8%'},
  transition: {duration: 0.5, delay: i * 0.06, ease: EASE},
});

function Person({quote, size = 'sm'}: {quote: Quote; size?: 'sm' | 'lg'}) {
  const avatar = size === 'lg' ? 'h-14 w-14' : 'h-10 w-10';

  return (
    <figcaption className={'flex items-center gap-3 text-left'}>
      <span className={`relative flex-shrink-0 overflow-hidden rounded-full ${avatar}`}>
        <Image src={quote.image} alt="" placeholder="blur" className={'object-cover'} />
      </span>
      <span className={'min-w-0'}>
        <span className={'block text-ui font-semibold text-neutral-900'}>{quote.author}</span>
        <span className={'block text-label text-neutral-500'}>{quote.role}</span>
      </span>
    </figcaption>
  );
}

/** The quote with its highlight in ink; the whole quote in ink when the highlight isn't found. */
function Highlighted({quote}: {quote: Quote}) {
  const at = quote.highlight ? quote.testimonial.indexOf(quote.highlight) : -1;

  if (!quote.highlight || at === -1) {
    return <span className={'text-neutral-900'}>{quote.testimonial}</span>;
  }

  const end = at + quote.highlight.length;

  return (
    <>
      {quote.testimonial.slice(0, at)}
      <span className={'text-neutral-900'}>{quote.highlight}</span>
      {quote.testimonial.slice(end)}
    </>
  );
}

export function QuoteWall({story, quotes}: {story: Quote; quotes: Quote[]}) {
  return (
    <div>
      <motion.figure {...reveal(0)} className={'flex flex-col items-start text-left sm:items-center sm:text-center'}>
        <blockquote
          className={
            'max-w-[40ch] font-display text-h3 font-semibold leading-[1.4] tracking-[-0.015em] text-balance text-neutral-500'
          }
        >
          &ldquo;
          <Highlighted quote={story} />
          &rdquo;
        </blockquote>
        <div className={'mt-10'}>
          <Person quote={story} size={'lg'} />
        </div>
      </motion.figure>

      <div className={'mt-20 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:mt-28 lg:grid-cols-3'}>
        {quotes.map((quote, i) => (
          <motion.figure
            key={quote.author}
            {...reveal(i + 1)}
            className={'flex flex-col justify-between gap-8 border-t border-neutral-200 pt-8'}
          >
            <blockquote className={'text-lead text-pretty text-neutral-900'}>
              &ldquo;{quote.testimonial}&rdquo;
            </blockquote>
            <Person quote={quote} />
          </motion.figure>
        ))}
      </div>
    </div>
  );
}
