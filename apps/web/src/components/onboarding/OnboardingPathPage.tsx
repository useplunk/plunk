import {Button, EASE_OUT} from '@plunk/ui';
import {motion} from 'framer-motion';
import {ArrowLeft, ArrowRight} from 'lucide-react';
import {NextSeo} from '../NextSeo';
import Link from 'next/link';
import {type ReactNode, useEffect} from 'react';

import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {type OnboardingPath, useOnboardingPath} from '../../lib/hooks/useOnboardingPath';

import {DomainStep} from './DomainStep';
import {FirstEmail} from './FirstEmail';
import {OnboardingLayout} from './OnboardingLayout';
import {ONBOARDING} from './paths';
import {useOnboardingGate} from './useOnboarding';

/** The page of one onboarding path: its steps, with whatever a step needs on the page itself under it. */
export function OnboardingPathPage({path, content = {}}: {path: OnboardingPath; content?: Record<string, ReactNode>}) {
  const isOpen = useOnboardingGate();
  const {activeProject} = useActiveProject();
  const {path: chosen, setPath} = useOnboardingPath(activeProject?.id);
  const {page, steps} = ONBOARDING[path];

  // Opened directly: remember the path, so the guide can follow it. An earlier choice stays.
  useEffect(() => {
    if (activeProject && !chosen) setPath(path);
  }, [activeProject, chosen, setPath, path]);

  if (!isOpen) return null;

  return (
    <>
      <NextSeo title={page.title} />
      <OnboardingLayout step={2} title={`${page.title}.`} intro={page.intro}>
        <div className="flex flex-col gap-3">
          {steps.map((step, index) => (
            <motion.div
              key={step.id}
              id={step.id}
              initial={{opacity: 0, y: 6}}
              animate={{opacity: 1, y: 0}}
              transition={{duration: 0.3, delay: 0.05 + index * 0.06, ease: EASE_OUT}}
              className="flex scroll-mt-4 flex-col gap-4 rounded-xl border border-neutral-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-neutral-50 text-xs font-semibold tabular-nums text-neutral-900">
                      {index + 1}
                    </span>
                    <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-900">
                      <step.icon className="h-5 w-5" />
                    </span>
                  </div>
                  <div className="flex flex-col gap-1 pt-0.5">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold text-neutral-900">{step.title}</h2>
                      {step.required && (
                        <span className="rounded bg-neutral-900 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-white">
                          Required
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-neutral-600 leading-relaxed">{step.description}</p>
                  </div>
                </div>
                {step.action && (
                  <Button asChild variant="outline" size="sm" className="sm:flex-shrink-0">
                    <Link href={step.action.href}>
                      {step.action.text}
                      <ArrowRight />
                    </Link>
                  </Button>
                )}
              </div>

              {step.id === 'domain' && (
                <div className="border-t border-neutral-100 pt-4">
                  <DomainStep />
                </div>
              )}
              {step.id === 'send' && (
                <div className="border-t border-neutral-100 pt-4">
                  <FirstEmail />
                </div>
              )}
              {content[step.id]}
            </motion.div>
          ))}
        </div>

        <div className="flex items-center justify-between">
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-500 hover:text-neutral-900 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
          <Button asChild>
            <Link href="/">
              Continue to dashboard
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </OnboardingLayout>
    </>
  );
}
