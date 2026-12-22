import {motion} from 'framer-motion';
import React from 'react';
import {EASE} from '../../lib/motion';

export type FeatureTile = {
  title: string;
  copy: string;
  picture: React.ReactNode;
  /**
   * `third` (the default) for the first row, which answers what visitors come
   * to check; `half` or `full` for the row of standout capabilities under it.
   */
  span?: 'third' | 'half' | 'full';
  /** Run the picture past the tile's bottom edge, so the tile crops it like a longer screen. */
  bleed?: boolean;
  /** Centre the picture in the space under the copy; for type, which has no edge to pin. */
  center?: boolean;
};

const SPANS = {
  third: 'lg:col-span-2',
  half: 'md:col-span-2 lg:col-span-3',
  full: 'md:col-span-2 lg:col-span-6',
};

/**
 * The capabilities under a feature page's hero, in the homepage bento's tile:
 * a run-in title and one sentence at the top, the picture pinned to the
 * bottom, one surface. Three across, then the wider tiles; at tablet width
 * the first tile takes the full row so the next two keep room for their
 * pictures.
 */
export function FeatureTiles({label, tiles}: {label: string; tiles: FeatureTile[]}) {
  return (
    <section aria-label={label} className={'mx-auto max-w-[88rem] px-6 pb-16 sm:px-10 sm:pb-24'}>
      <div className={'grid gap-4 md:grid-cols-2 lg:grid-cols-6'}>
        {tiles.map((tile, i) => (
          <motion.div
            key={tile.title}
            initial={{opacity: 0, y: 10}}
            whileInView={{opacity: 1, y: 0}}
            viewport={{once: true, margin: '-8%'}}
            transition={{duration: 0.5, delay: (i % 3) * 0.1, ease: EASE}}
            className={`flex min-w-0 flex-col overflow-hidden rounded-card bg-tile p-8 sm:p-10 ${
              SPANS[tile.span ?? 'third']
            } ${i === 0 ? 'md:col-span-2' : ''}`}
          >
            <p className={'max-w-[36ch] text-lead text-neutral-600'}>
              <span className={'font-semibold text-neutral-900'}>{tile.title}</span> {tile.copy}
            </p>
            {/* Mock data with made-up names stays out of search snippets. */}
            <div
              className={`mt-10 flex min-w-0 flex-1 flex-col ${tile.center ? 'justify-center' : 'justify-end'} ${
                tile.bleed ? '-mb-12 sm:-mb-14' : ''
              }`}
              data-nosnippet
            >
              {tile.picture}
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
