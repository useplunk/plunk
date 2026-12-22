import React from 'react';

// Heights give each mark roughly equal visual area (height ∝ 1/√aspect ratio,
// from each SVG's viewBox), so wide wordmarks don't outweigh compact ones.
// Krumzi and Dodo are then nudged by eye for their solid / thin strokes.
const customers: {name: string; url: string; logo: string; imgClassName: string}[] = [
  {name: 'Krumzi', url: 'https://krumzi.com', logo: '/assets/krumzi.svg', imgClassName: 'h-[26px]'},
  {name: 'Waidwissen', url: 'https://waidwissen.com', logo: '/assets/waidwissen.svg', imgClassName: 'h-[23.5px]'},
  {name: 'Dodo Payments', url: 'https://dodopayments.com', logo: '/assets/dodo.svg', imgClassName: 'h-[25px]'},
  {name: 'SnowSEO', url: 'https://snowseo.com', logo: '/assets/snowseo.svg', imgClassName: 'h-[31px]'},
  {name: 'Viral', url: 'https://viral.app', logo: '/assets/viral.svg', imgClassName: 'h-[33px]'},
  {name: 'Superblog', url: 'https://superblog.ai', logo: '/assets/superblog.svg', imgClassName: 'h-[29.5px]'},
];

/**
 * The customer logo wall: a 3×2 hairline grid (2×3 on mobile) so six logos
 * never leave an orphan row. Resting opacity stays at 60%: lower reads as a
 * placeholder row rather than as customers. The mobile scale keeps the widest
 * marks inside their cells without changing their relative balance.
 */
export function CustomerLogos({className = ''}: {className?: string}) {
  return (
    <ul
      className={`grid w-full max-w-4xl grid-cols-2 gap-px border-y border-neutral-200 bg-neutral-200 sm:grid-cols-3 ${className}`}
    >
      {customers.map(c => (
        <li key={c.name} className={'flex h-24 items-center justify-center bg-white px-4 sm:h-28'}>
          <a href={c.url} target={'_blank'} rel={'noopener noreferrer'} className={'group'} aria-label={c.name}>
            <img
              src={c.logo}
              alt={c.name}
              className={`${c.imgClassName} w-auto max-w-none opacity-60 max-sm:scale-[0.82] grayscale transition-all duration-300 group-hover:opacity-100 group-hover:grayscale-0 dark:invert dark:group-hover:grayscale`}
            />
          </a>
        </li>
      ))}
    </ul>
  );
}
