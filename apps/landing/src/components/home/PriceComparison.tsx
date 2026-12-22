import {motion} from 'framer-motion';
import React from 'react';
import {EASE} from '../../lib/motion';

/**
 * What a month of the same volume costs everywhere, drawn to scale. A monthly
 * bill is a number readers know from their own invoices, where per-email
 * prices make them count decimal places; the bar makes the multiple the first
 * thing you see instead of the last thing you work out.
 *
 * Plunk's bar is solid black and the rest are pale grey, so the comparison has
 * a subject. The multiples are stated as well as drawn, because "4x" is the
 * sentence a reader repeats to someone else and a bar length is not.
 */

export interface PriceRow {
  name: string;
  /** The monthly price of the cheapest plan that covers the compared volume, in `currency`. */
  monthly: number;
  /** Plunk bills in EUR; competitors publish USD prices, shown as published. */
  currency: 'EUR' | 'USD';
  logo?: React.ReactNode;
}

/**
 * Bars and multiples compare in USD, so EUR rows are converted first. The ECB
 * reference rate on 2026-12-21; the multiples on the page are only as current
 * as this number, so update it when you update the prices.
 */
const USD_PER_EUR = 1.0707;

const SYMBOL = {EUR: '€', USD: '$'} as const;

function inUsd(row: PriceRow): number {
  return row.currency === 'EUR' ? row.monthly * USD_PER_EUR : row.monthly;
}

/** "$20", but "$19.95" and "$26.50" when there are cents. */
function formatPrice(row: PriceRow): string {
  return `${SYMBOL[row.currency]}${Number.isInteger(row.monthly) ? row.monthly : row.monthly.toFixed(2)}`;
}

/** "2.5x", but "3x" rather than "3.0x". */
function formatMultiple(multiple: number): string {
  const rounded = Math.round(multiple * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}x`;
}

export function PriceComparison({rows}: {rows: PriceRow[]}) {
  const max = Math.max(...rows.map(inUsd));
  const base = Math.min(...rows.map(inUsd));

  return (
    <figure className={'flex flex-col gap-3'}>
      {rows.map((row, i) => {
        const usd = inUsd(row);
        const us = usd === base;
        const multiple = usd / base;
        return (
          // The row drives its bar: a bar starts at scaleX 0, so it has no area for
          // its own in-view check, and on phones it sits inside the 15% margin.
          <motion.div
            key={row.name}
            initial={'hidden'}
            whileInView={'shown'}
            viewport={{once: true, margin: '-15%'}}
            variants={{
              hidden: {opacity: 0, y: 8},
              shown: {opacity: 1, y: 0, transition: {duration: 0.4, delay: i * 0.09, ease: EASE}},
            }}
            // On phones the name sits above its bar: beside it, the track is
            // narrower than the space reserved for the readout and the bars collapse.
            className={'grid grid-cols-1 gap-2 sm:grid-cols-[9rem_1fr] sm:items-center sm:gap-5'}
          >
            <div className={`flex items-center gap-2.5 ${us ? 'text-neutral-900' : 'text-neutral-400'}`}>
              {row.logo}
              <span
                className={`truncate font-display font-semibold tracking-[-0.01em] ${
                  us ? 'text-neutral-900' : 'text-neutral-600'
                }`}
              >
                {row.name}
              </span>
            </div>

            {/* The bar and its readout share one track, with the price sitting
                just past the end of the bar rather than pinned to the far right
                of the container, so no hole opens down the middle of the chart.
                Every bar is measured from the same zero, which is what makes the
                lengths comparable.

                The bar's width is a fraction of the track *minus* the space the
                readout needs; scaled against the full track, the longest bar
                would push its own price label past the right edge. */}
            <div className={'flex items-center gap-3'}>
              <motion.div
                variants={{
                  hidden: {scaleX: 0},
                  shown: {scaleX: 1, transition: {duration: 0.75, delay: 0.1 + i * 0.09, ease: EASE}},
                }}
                style={{width: `calc((100% - 7.5rem) * ${usd / max})`}}
                className={`h-8 flex-shrink-0 origin-left rounded-md ${
                  us ? 'bg-neutral-900' : 'bg-neutral-300'
                }`}
              />
              <div className={'flex min-w-0 items-baseline gap-2 tabular-nums'}>
                <span className={`text-ui ${us ? 'font-semibold text-neutral-900' : 'text-neutral-600'}`}>
                  {formatPrice(row)}
                </span>
                {!us && (
                  <span className={'text-ui font-semibold text-neutral-900'}>{formatMultiple(multiple)}</span>
                )}
              </div>
            </div>
          </motion.div>
        );
      })}
    </figure>
  );
}
