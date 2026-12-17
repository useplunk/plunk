import {Card} from '@plunk/ui';
import Link from 'next/link';
import type {ReactNode} from 'react';

/** One item in a list's card view: a link over the body, with a footer row for dates and actions. */
export function ListCard({
  href,
  label,
  footer,
  actions,
  children,
}: {
  href: string;
  /** What following the link does, e.g. "Open Welcome series". */
  label: string;
  footer: ReactNode;
  actions: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="transition-colors hover:border-neutral-300 flex flex-col [&:has([data-card-link]:focus-visible)]:ring-2 [&:has([data-card-link]:focus-visible)]:ring-ring [&:has([data-card-link]:focus-visible)]:ring-offset-2">
      <Link
        href={href}
        data-card-link=""
        className="flex-1 block p-6 pb-4 hover:bg-neutral-50/50 transition-colors rounded-t-xl focus-visible:outline-none"
        aria-label={label}
      >
        {children}
      </Link>
      <div className="px-6 py-2 border-t border-neutral-100 flex items-center justify-between gap-3 text-xs text-neutral-400">
        {footer}
        {actions}
      </div>
    </Card>
  );
}

/** A card's first lines: the name with its status beside it, over an optional description. */
export function ListCardTitle({title, badge, detail}: {title: string; badge: ReactNode; detail?: ReactNode}) {
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold text-neutral-900 leading-snug truncate">{title}</h3>
        {badge}
      </div>
      {detail && <p className="mt-0.5 text-sm text-neutral-500 truncate">{detail}</p>}
    </>
  );
}
