import type {SecurityLevel} from '@plunk/types';
import {cn, Skeleton} from '@plunk/ui';
import type {LucideIcon} from 'lucide-react';
import type {ReactNode} from 'react';

/** One boxed block of a settings tab. */
export function SettingsPanel({
  title,
  tone = 'default',
  children,
}: {
  title?: string;
  tone?: 'default' | 'danger';
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-sm">
      {title && (
        <header className="px-6 pt-5 pb-1">
          <h2
            className={cn(
              'text-base font-semibold tracking-tight',
              tone === 'danger' ? 'text-red-700' : 'text-neutral-900',
            )}
          >
            {title}
          </h2>
        </header>
      )}
      {children}
    </section>
  );
}

const TILE: Record<SecurityLevel | 'neutral', string> = {
  healthy: 'bg-green-50 text-green-600',
  neutral: 'bg-neutral-100 text-neutral-600',
  warning: 'bg-amber-50 text-amber-600',
  critical: 'bg-red-50 text-red-600',
};

export interface Verdict {
  tone: SecurityLevel | 'neutral';
  icon: LucideIcon;
  title: string;
  body: string;
}

/** The head of a panel that says how things stand, with the one action that matters beside it. */
export function VerdictHeader({verdict, children}: {verdict: Verdict | undefined; children?: ReactNode}) {
  const Icon = verdict?.icon;

  return (
    <header className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        {verdict && Icon ? (
          <>
            <span
              aria-hidden
              className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', TILE[verdict.tone])}
            >
              <Icon className="h-5 w-5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold tracking-tight text-balance text-neutral-900">{verdict.title}</h2>
              <p className="mt-0.5 max-w-prose text-sm text-pretty text-neutral-500">{verdict.body}</p>
            </div>
          </>
        ) : (
          <>
            <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-72 max-w-full" />
            </div>
          </>
        )}
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">{children}</div>}
    </header>
  );
}

/** The colour of a figure that has a limit. */
export const LEVEL_TEXT: Record<SecurityLevel, string> = {
  healthy: 'text-neutral-900',
  warning: 'text-amber-700',
  critical: 'text-red-700',
};

const LEVEL_FILL: Record<SecurityLevel, string> = {
  healthy: 'bg-neutral-900',
  warning: 'bg-amber-500',
  critical: 'bg-red-600',
};

/** A figure drawn against its limit. A tiny non-zero one still shows a sliver, so it doesn't read as zero. */
export function LevelBar({
  percentage,
  level,
  children,
}: {
  percentage: number;
  level: SecurityLevel;
  children?: ReactNode;
}) {
  return (
    <div aria-hidden className="relative h-1.5 rounded-full bg-neutral-100">
      <div
        className={cn('h-full rounded-full transition-[width] duration-500 ease-out', LEVEL_FILL[level])}
        style={{width: percentage > 0 ? `max(4px, ${Math.min(100, percentage)}%)` : '0px'}}
      />
      {children}
    </div>
  );
}
