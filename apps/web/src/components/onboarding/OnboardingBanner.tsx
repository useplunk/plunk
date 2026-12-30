import {Button, cn} from '@plunk/ui';
import {ArrowRight, Check, ChevronDown, X} from 'lucide-react';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {useEffect, useId, useState} from 'react';
import {toast} from 'sonner';

import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {useDomainDns, useDomains} from '../../lib/hooks/useDomains';
import {canManageProject} from '../../lib/hooks/useProject';

import {guidance, type Guidance} from './guidance';
import type {GuideStep} from './paths';
import {useOnboarding} from './useOnboarding';

const ICON_TONE: Record<Guidance['tone'], string> = {
  neutral: 'text-neutral-900',
  problem: 'text-red-600',
  waiting: 'text-amber-600',
  done: 'text-green-600',
};

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

/** The setup guide above every dashboard page: the next step in one line, with the whole list behind it. */
export function OnboardingBanner() {
  const router = useRouter();
  const {activeProject} = useActiveProject();
  const {phase, path, steps, setupState, choice, choose} = useOnboarding();
  const [isOpen, setIsOpen] = useState(false);
  const listId = useId();

  const isVisible = phase === 'active' || phase === 'finished';
  const isDomainPending = isVisible && !setupState?.hasVerifiedDomain;
  const {domains} = useDomains(isVisible ? activeProject?.id : undefined);
  // On every page, so it looks less often than the page with the records.
  const {dns} = useDomainDns(isDomainPending ? domains?.[0]?.id : undefined, {every: 30_000});

  // Remembered, so a project that needs no guide isn't asked about again on every page.
  const isSettled = phase === 'none' && choice !== 'over';
  useEffect(() => {
    if (isSettled) choose('over');
  }, [isSettled, choose]);

  if (!activeProject) return null;

  // Someone who chose a path most likely gets the guide, so its place is kept while it loads.
  if (phase === 'loading' && choice === null && path) {
    return <div aria-hidden className="mb-6 h-[6.25rem] rounded-xl border border-neutral-200 bg-white sm:h-14" />;
  }
  if (!isVisible) return null;

  const {
    icon: Icon,
    tone,
    message,
    action,
  } = guidance({
    steps,
    latestEmailStatus: setupState?.latestEmailStatus,
    domains,
    dns,
    canManage: canManageProject(activeProject),
  });
  const isHere = action && withoutHash(router.asPath) === withoutHash(action.href);

  const close = () => {
    if (phase === 'finished') {
      choose('over');
      return;
    }
    choose('dismissed');
    toast('Setup hidden. “Finish setup” in the sidebar brings it back.');
  };

  return (
    <section aria-label="Setup" className="mb-6 rounded-xl border border-neutral-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 py-2 pr-2 pl-4 sm:min-h-[3.375rem] sm:flex-nowrap">
        <p
          role="status"
          className="flex min-w-0 flex-1 items-start gap-2.5 py-1.5 text-sm font-medium text-neutral-900"
        >
          <Icon aria-hidden className={cn('mt-0.5 h-4 w-4 shrink-0', ICON_TONE[tone])} />
          <span className="min-w-0 text-pretty break-words">{message}</span>
        </p>

        <div className="order-last flex w-full flex-row-reverse items-center justify-between gap-2 sm:order-none sm:w-auto sm:flex-row">
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={listId}
            onClick={() => setIsOpen(open => !open)}
            className={cn(
              'flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium whitespace-nowrap text-neutral-600 tabular-nums transition-colors hover:bg-hover hover:text-neutral-900',
              focusRing,
            )}
          >
            {steps.filter(({done}) => done).length} of {steps.length} done
            <ChevronDown
              aria-hidden
              className={cn(
                'h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none',
                isOpen && 'rotate-180',
              )}
            />
          </button>
          {action && !isHere && (
            <Button asChild size="sm" variant={action.isOptional ? 'outline' : 'default'}>
              <Link href={action.href}>
                {action.text}
                <ArrowRight />
              </Link>
            </Button>
          )}
        </div>

        <button
          type="button"
          onClick={close}
          aria-label={phase === 'finished' ? 'Close' : 'Hide setup'}
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center self-start rounded-md text-neutral-500 transition-colors hover:bg-hover hover:text-neutral-900 sm:h-8 sm:w-8 sm:self-center',
            focusRing,
          )}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div id={listId} hidden={!isOpen} className="border-t border-neutral-200 p-2">
        <StepList steps={steps} />
        {!path && (
          <Link
            href="/onboarding"
            className={cn(
              'mt-1 flex rounded-md px-2 py-2 text-sm text-neutral-600 hover:bg-hover hover:text-neutral-900',
              focusRing,
            )}
          >
            Choose what you’ll use Plunk for to see the steps after this
          </Link>
        )}
      </div>
    </section>
  );
}

function StepList({steps}: {steps: GuideStep[]}) {
  return (
    <ol>
      {steps.map(({id, title, href, done}, index) => (
        <li key={id}>
          {done ? (
            <p className="flex items-center gap-2.5 px-2 py-2 text-sm text-neutral-500">
              <Check aria-hidden className="h-4 w-4 shrink-0 text-green-600" />
              {title}
              <span className="sr-only"> (done)</span>
            </p>
          ) : (
            <Link
              href={href}
              className={cn(
                'group flex items-center gap-2.5 rounded-md px-2 py-2 text-sm text-neutral-900 transition-colors hover:bg-hover',
                focusRing,
              )}
            >
              <span aria-hidden className="w-4 shrink-0 text-center text-xs font-medium text-neutral-500 tabular-nums">
                {index + 1}
              </span>
              {title}
              <ArrowRight
                aria-hidden
                className="ml-auto h-3.5 w-3.5 text-neutral-400 transition-transform group-hover:translate-x-0.5"
              />
            </Link>
          )}
        </li>
      ))}
    </ol>
  );
}

function withoutHash(href: string): string {
  return href.split('#')[0]!;
}
