import {SquarePen} from 'lucide-react';

const dateFormat = new Intl.DateTimeFormat('en', {year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC'});

/** The quiet line under a page: when it last changed and where to fix it. */
export function PageMeta({lastModified, editUrl}: {lastModified?: Date; editUrl: string}) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[13px] text-slate-text">
      {lastModified ? (
        <p>
          Updated <time dateTime={lastModified.toISOString()}>{dateFormat.format(lastModified)}</time>
        </p>
      ) : (
        <span />
      )}
      <a
        href={editUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 font-medium transition-colors hover:text-ink"
      >
        <SquarePen className="size-3.5" aria-hidden />
        Edit this page
      </a>
    </div>
  );
}
