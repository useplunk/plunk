import type {ProjectSetupState} from '@plunk/types';
import {EASE_OUT} from '@plunk/ui';
import {AnimatePresence, motion} from 'framer-motion';
import {ArrowRight, Check, X} from 'lucide-react';
import Link from 'next/link';
import {useRouter} from 'next/router';

import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {useDomainDns, useDomains} from '../../lib/hooks/useDomains';
import {useOnboardingComplete} from '../../lib/hooks/useOnboardingComplete';
import {type OnboardingPath, useOnboardingPath} from '../../lib/hooks/useOnboardingPath';
import {useOnboardingStatus} from '../../lib/hooks/useOnboardingStatus';
import {useProjectSetupState} from '../../lib/hooks/useProjectSetupState';

import {pendingText} from '../domains/VerificationCheck';

import {ONBOARDING} from './paths';

function bannerSteps(path: OnboardingPath, setup: ProjectSetupState) {
  return ONBOARDING[path].steps.flatMap(({id, icon, action, banner}) => {
    const href = action?.href ?? `/onboarding/${path}`;
    return banner ? [{id, icon, title: banner.title, href, done: banner.isDone?.(setup) ?? false}] : [];
  });
}

export function OnboardingBanner() {
  const router = useRouter();
  const {activeProject} = useActiveProject();
  const {path} = useOnboardingPath(activeProject?.id);

  if (!activeProject || !path || router.pathname.startsWith('/onboarding')) return null;

  return <ActiveBanner projectId={activeProject.id} path={path} />;
}

function ActiveBanner({projectId, path}: {projectId: string; path: OnboardingPath}) {
  const status = useOnboardingStatus();
  const {clearPath} = useOnboardingPath(projectId);
  const {markComplete} = useOnboardingComplete(projectId);
  const {setupState} = useProjectSetupState(projectId, {poll: status === 'show'});

  const steps = setupState ? bannerSteps(path, setupState) : [];
  const visible = status === 'show' && steps.length > 0;

  // The banner is on every page, so it looks less often than the page with the records.
  const isDomainPending = visible && !setupState?.hasVerifiedDomain;
  const {domains} = useDomains(isDomainPending ? projectId : undefined);
  const {dns} = useDomainDns(isDomainPending ? domains?.[0]?.id : undefined, {every: 30_000});

  const doneCount = steps.filter(s => s.done).length;
  const currentStepId = steps.find(s => !s.done)?.id;

  const handleDismiss = () => {
    markComplete();
    clearPath();
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{opacity: 0, y: -6}}
          animate={{opacity: 1, y: 0}}
          exit={{opacity: 0, y: -6}}
          transition={{duration: 0.25, ease: EASE_OUT}}
          className="mb-6 rounded-xl border border-neutral-200 bg-white shadow-sm"
        >
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-5">
            <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-start sm:justify-center">
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-semibold text-neutral-900">Finish your setup</p>
                <p className="text-xs text-neutral-500 tabular-nums">
                  {doneCount} of {steps.length} {doneCount === 1 ? 'step' : 'steps'} done
                </p>
              </div>
              <button
                type="button"
                onClick={handleDismiss}
                className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 transition-colors sm:hidden"
                aria-label="Dismiss setup guide"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-1 flex-wrap items-center gap-2 sm:justify-center lg:justify-end">
              {steps.map((step, index) => {
                const Icon = step.icon;
                const isCurrent = step.id === currentStepId;
                const base =
                  'group relative inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-[color,background-color,border-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';
                const variant = step.done
                  ? 'border-green-200 bg-green-50 text-green-900 hover:border-green-300'
                  : isCurrent
                    ? 'border-neutral-900 bg-neutral-900 text-white hover:bg-neutral-800'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300 hover:text-neutral-900';
                return (
                  <Link key={step.id} href={step.href} className={`${base} ${variant}`}>
                    <span
                      className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums ${
                        step.done
                          ? 'bg-green-600 text-white'
                          : isCurrent
                            ? 'bg-white text-neutral-900'
                            : 'bg-neutral-100 text-neutral-500'
                      }`}
                    >
                      {step.done ? <Check className="h-2.5 w-2.5" /> : index + 1}
                    </span>
                    <Icon className="h-3.5 w-3.5 opacity-80" />
                    <span>
                      {step.title}
                      {step.id === 'domain' && !step.done && dns && (
                        <span className="font-normal opacity-80"> · {pendingText(dns)}</span>
                      )}
                    </span>
                    {isCurrent && (
                      <ArrowRight className="h-3 w-3 opacity-80 transition-transform group-hover:translate-x-0.5" />
                    )}
                  </Link>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleDismiss}
              className="hidden h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 transition-colors sm:flex"
              aria-label="Dismiss setup guide"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
