import {cn, EASE_OUT} from '@plunk/ui';
import {motion} from 'framer-motion';
import {ArrowRight} from 'lucide-react';
import {NextSeo} from '../../components/NextSeo';
import {useRouter} from 'next/router';

import {OnboardingLayout} from '../../components/onboarding/OnboardingLayout';
import {ONBOARDING} from '../../components/onboarding/paths';
import {useOnboardingGate} from '../../components/onboarding/useOnboarding';
import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {useConfig} from '../../lib/hooks/useConfig';
import {ONBOARDING_PATHS, type OnboardingPath, useOnboardingPath} from '../../lib/hooks/useOnboardingPath';

export default function OnboardingWelcome() {
  const router = useRouter();
  const isOpen = useOnboardingGate();
  const {activeProject} = useActiveProject();
  const {setPath} = useOnboardingPath(activeProject?.id);
  const {data: config} = useConfig();
  const paths = ONBOARDING_PATHS.filter(id => id !== 'agent' || config?.features.mcp.url);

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
        intro="To send, you need a domain you own and access to its DNS. How do you plan to use Plunk?"
      >
        <div className="grid gap-4 md:grid-cols-3">
          {paths.map((id, index) => {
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
                className={cn(
                  'group flex flex-col gap-5 rounded-xl border border-neutral-200 bg-white p-6 text-left shadow-sm transition-colors hover:border-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  id === 'agent' && 'md:col-span-3 md:flex-row md:items-center',
                )}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-900">
                  <path.icon className="h-5 w-5" />
                </span>
                <div className="flex flex-1 flex-col gap-1.5">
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
          Not sure? Pick the closest fit — you can do the rest once you&#39;re set up.
        </p>
      </OnboardingLayout>
    </>
  );
}
