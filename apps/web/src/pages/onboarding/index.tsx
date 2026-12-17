import {EASE_OUT} from '@plunk/ui';
import {motion} from 'framer-motion';
import {ArrowRight} from 'lucide-react';
import {NextSeo} from 'next-seo';
import {useRouter} from 'next/router';

import {OnboardingLayout} from '../../components/onboarding/OnboardingLayout';
import {ONBOARDING} from '../../components/onboarding/paths';
import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {useOnboardingGate} from '../../lib/hooks/useOnboardingGate';
import {ONBOARDING_PATHS, type OnboardingPath, useOnboardingPath} from '../../lib/hooks/useOnboardingPath';

export default function OnboardingWelcome() {
  const router = useRouter();
  const isOpen = useOnboardingGate();
  const {activeProject} = useActiveProject();
  const {setPath} = useOnboardingPath(activeProject?.id);

  if (!isOpen) return null;

  const handleSelect = (id: OnboardingPath) => {
    setPath(id);
    void router.push(`/onboarding/${id}`);
  };

  return (
    <>
      <NextSeo title="Welcome to Plunk" />
      <OnboardingLayout
        step={1}
        wide
        title="Welcome to Plunk."
        intro="Two minutes of setup and you’ll be sending. How do you plan to use Plunk?"
      >
        <div className="grid gap-4 md:grid-cols-3">
          {ONBOARDING_PATHS.map((id, index) => {
            const path = ONBOARDING[id];
            return (
              <motion.button
                key={id}
                type="button"
                onClick={() => handleSelect(id)}
                initial={{opacity: 0, y: 8}}
                animate={{opacity: 1, y: 0}}
                transition={{duration: 0.35, delay: 0.08 + index * 0.06, ease: EASE_OUT}}
                whileHover={{y: -2}}
                whileTap={{scale: 0.995}}
                className="group flex flex-col gap-5 rounded-xl border border-neutral-200 bg-white p-6 text-left shadow-sm transition-colors hover:border-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-900">
                    <path.icon className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-medium text-neutral-400 tabular-nums">{path.duration}</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  <h2 className="text-base font-semibold text-neutral-900">{path.title}</h2>
                  <p className="text-sm text-neutral-600 leading-relaxed">{path.description}</p>
                </div>
                <div className="flex items-center gap-1.5 text-sm font-medium text-neutral-900">
                  <span>Start here</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </div>
              </motion.button>
            );
          })}
        </div>

        <p className="text-xs text-neutral-500">
          Not sure? Pick the closest fit — you can do all three once you&#39;re set up.
        </p>
      </OnboardingLayout>
    </>
  );
}
