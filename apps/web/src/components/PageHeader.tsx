import {Button} from '@plunk/ui';
import {ArrowLeft} from 'lucide-react';
import Link from 'next/link';
import type {ReactNode} from 'react';

/** The title block at the top of a dashboard page, with its main actions beside it. */
export function PageHeader({
  title,
  badge,
  description,
  backHref,
  children,
}: {
  title: string;
  badge?: ReactNode;
  description?: ReactNode;
  /** The list this page belongs to. */
  backHref?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="flex flex-1 min-w-0 items-center gap-3 sm:gap-4">
        {backHref && (
          <Button asChild variant="ghost" size="sm">
            <Link href={backHref} aria-label="Back">
              <ArrowLeft />
            </Link>
          </Button>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3">
            <h1 className={`text-2xl sm:text-3xl font-bold text-neutral-900 ${badge ? 'truncate' : ''}`}>{title}</h1>
            {badge}
          </div>
          {description && <p className="text-neutral-500 mt-2 text-sm sm:text-base">{description}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}
