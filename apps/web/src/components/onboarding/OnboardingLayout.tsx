import {EASE_OUT} from '@plunk/ui';
import {motion} from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {type CSSProperties, type ReactNode} from 'react';

import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {useOnboardingComplete} from '../../lib/hooks/useOnboardingComplete';

const STEPS = [1, 2] as const;

const backgroundStyle: CSSProperties = {
  backgroundColor: 'var(--color-neutral-50)',
  backgroundImage: 'radial-gradient(var(--dot-grid) 1px, transparent 1px)',
  backgroundSize: '20px 20px',
};

/** The shell of every onboarding page: progress, a way out, and the page's heading. */
export function OnboardingLayout({
  step,
  title,
  intro,
  wide = false,
  children,
}: {
  /** Left out on a page outside the setup, which has no progress and nothing to skip. */
  step?: (typeof STEPS)[number];
  title: string;
  intro: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const {activeProject} = useActiveProject();
  const {markComplete} = useOnboardingComplete(activeProject?.id);

  const skip = () => {
    markComplete();
    void router.push('/');
  };

  return (
    <div className="h-screen flex flex-col overflow-y-auto" style={backgroundStyle}>
      <header className="flex items-center justify-between px-6 py-5 sm:px-10">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-white shadow-sm border border-neutral-200 flex items-center justify-center p-1">
            <Image src="/assets/logo.svg" alt="" aria-hidden width={24} height={24} className="dark:invert" />
          </div>
          <span className="text-lg font-bold tracking-tight text-neutral-900">Plunk</span>
        </Link>

        {step && (
          <>
            <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-neutral-500">
              <span className="tabular-nums">
                Step {step} of {STEPS.length}
              </span>
              <div className="flex items-center gap-1.5 ml-1">
                {STEPS.map(d => (
                  <span
                    key={d}
                    className={`h-1.5 w-1.5 rounded-full transition-colors ${
                      d <= step ? 'bg-neutral-900' : 'bg-neutral-300'
                    }`}
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={skip}
              className="text-sm text-neutral-500 hover:text-neutral-900 transition-colors"
            >
              Skip setup
            </button>
          </>
        )}
      </header>

      <main className="flex-1 flex justify-center px-4 pb-16 pt-4 sm:pb-24 sm:pt-8">
        <motion.div
          initial={{opacity: 0, y: 8}}
          animate={{opacity: 1, y: 0}}
          transition={{duration: 0.35, ease: EASE_OUT}}
          className={`flex w-full flex-col gap-6 ${wide ? 'max-w-5xl' : 'max-w-2xl'}`}
        >
          <header className="flex flex-col gap-2">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-neutral-900">{title}</h1>
            <p className="text-base text-neutral-600 max-w-xl leading-relaxed">{intro}</p>
          </header>
          {children}
        </motion.div>
      </main>
    </div>
  );
}
