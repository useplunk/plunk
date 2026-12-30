import React, {useId} from 'react';

/**
 * One block of the account page: what it is on the left, its controls on the right (stacked on
 * small screens). Sections are divided by a rule rather than boxed in cards, so the page reads as
 * one list of settings.
 */
export function AccountSection({
  title,
  description,
  badge,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="grid gap-x-12 gap-y-4 border-t border-neutral-200 py-8 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]"
    >
      <div>
        <h2 id={headingId} className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
          {title}
          {badge}
        </h2>
        {description && <p className="mt-1 text-sm text-pretty text-neutral-500">{description}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/**
 * The rows of a section: a thing on the left, its one action on the right edge. Unboxed, so every
 * section reads the same; the negative margin lines the first row up with the section title.
 */
export function AccountRows({children}: {children: React.ReactNode}) {
  return <ul className="-my-3 divide-y divide-neutral-200/70">{children}</ul>;
}

export function AccountRow({
  title,
  detail,
  leading,
  action,
}: {
  title: React.ReactNode;
  detail?: React.ReactNode;
  leading?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <li className="flex min-h-14 items-center gap-3 py-3">
      {leading}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-neutral-900">{title}</div>
        {detail && <div className="mt-0.5 text-[13px] text-neutral-500">{detail}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </li>
  );
}
