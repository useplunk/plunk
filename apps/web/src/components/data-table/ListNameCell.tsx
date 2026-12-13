import Link from 'next/link';
import type {ReactNode} from 'react';

/** The first column of a list: the item's name as a link, over one line that describes it. */
export function ListNameCell({href, name, detail}: {href: string; name: string; detail?: ReactNode}) {
  return (
    <div className="min-w-0">
      <Link
        href={href}
        className="block truncate text-sm font-medium text-neutral-900 hover:text-neutral-700 focus-visible:outline-none focus-visible:underline"
      >
        {name}
      </Link>
      {detail && (
        <p className="truncate text-xs text-neutral-500" title={typeof detail === 'string' ? detail : undefined}>
          {detail}
        </p>
      )}
    </div>
  );
}
