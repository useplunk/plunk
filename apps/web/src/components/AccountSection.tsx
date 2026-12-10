import {cn, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@plunk/ui';
import type {LucideIcon} from 'lucide-react';
import type {FormEvent, ReactNode} from 'react';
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
        <p className="truncate text-sm font-medium text-neutral-900">{title}</p>
        {detail && <div className="mt-0.5 text-[13px] text-neutral-500">{detail}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </li>
  );
}

export const accountDialogClass =
  'outline-none w-[calc(100%-2rem)] gap-0 overflow-hidden rounded-xl p-0 shadow-xl sm:max-w-md sm:rounded-xl';

/** Text fields in account dialogs: red when invalid, matching the code boxes beside them. */
export const accountFieldClass = 'aria-[invalid=true]:border-red-500 aria-[invalid=true]:focus-visible:ring-red-500/40';

/**
 * The frame every account dialog uses (password, two-factor). Matches ConfirmDialog in @plunk/ui (icon tile, title, grey
 * footer bar), so these read as the same system rather than a one-off flow.
 */
export function AccountDialogShell({
  icon: Icon,
  tone = 'default',
  step,
  title,
  description,
  children,
  footer,
  onSubmit,
}: {
  icon: LucideIcon;
  tone?: 'default' | 'destructive';
  /** "Step 1 of 2", for the setup flow, so it's clear another screen follows. */
  step?: string;
  title: string;
  description: ReactNode;
  children?: ReactNode;
  footer: ReactNode;
  onSubmit?: (event: FormEvent) => void;
}) {
  const body = (
    <>
      {/* On phones the footer stacks its buttons, so the body leaves room for both of them. */}
      <div className="max-h-[calc(90dvh-9rem)] overflow-y-auto p-6 sm:max-h-[calc(90vh-4rem)]">
        <div className="mb-4 flex items-center justify-between">
          <div
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-lg',
              tone === 'destructive' ? 'bg-red-50 text-red-600' : 'bg-neutral-100 text-neutral-700',
            )}
          >
            <Icon className="h-5 w-5" strokeWidth={1.75} />
          </div>
          {step && <span className="text-xs font-medium text-neutral-500 tabular-nums">{step}</span>}
        </div>
        <DialogHeader className="space-y-1.5 text-left">
          <DialogTitle className="text-base leading-6 font-semibold tracking-normal text-neutral-900">
            {title}
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-neutral-500">{description}</DialogDescription>
        </DialogHeader>
        {children && <div className="mt-6">{children}</div>}
      </div>
      <DialogFooter className="gap-2 border-t border-neutral-100 bg-neutral-50 px-6 py-3">{footer}</DialogFooter>
    </>
  );

  return onSubmit ? (
    <form
      noValidate
      onSubmit={event => {
        event.preventDefault();
        onSubmit(event);
      }}
    >
      {body}
    </form>
  ) : (
    body
  );
}
