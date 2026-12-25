import {NextSeo} from 'next-seo';
import {useEffect, useState} from 'react';
import useSWR from 'swr';

import {DashboardLayout} from '../components/DashboardLayout';
import {ApiKeysSummary} from '../components/home/ApiKeysSummary';
import {HomeNotice} from '../components/home/HomeNotice';
import {QuickStart} from '../components/home/QuickStart';
import {RecentActivity} from '../components/home/RecentActivity';
import {StatCards} from '../components/home/StatCards';
import {useActiveProject} from '../lib/contexts/ActiveProjectProvider';
import {pluralize} from '../lib/format';
import {useConfig} from '../lib/hooks/useConfig';
import {useDashboardStats} from '../lib/hooks/useDashboardStats';
import {useOnboardingPath} from '../lib/hooks/useOnboardingPath';
import {useOnboardingStatus} from '../lib/hooks/useOnboardingStatus';
import {useProjectSecurity} from '../lib/hooks/useProjectSecurity';
import {useProjectSetupState} from '../lib/hooks/useProjectSetupState';
import {useUser} from '../lib/hooks/useUser';

export default function Index() {
  const {activeProject} = useActiveProject();
  const stats = useDashboardStats();
  const {setupState} = useProjectSetupState(activeProject?.id);
  const {securityMetrics} = useProjectSecurity(activeProject?.id);
  const {data: config} = useConfig();
  const {data: user} = useUser();
  const onboardingStatus = useOnboardingStatus();
  const {path: onboardingPath} = useOnboardingPath(activeProject?.id);
  const [greeting] = useState(getGreeting);

  useConsoleGreeting();

  // The onboarding banner above the page already says what to do next
  const showQuickStart = !(onboardingStatus === 'show' && onboardingPath);

  return (
    <>
      <NextSeo title="Dashboard" />
      <DashboardLayout>
        <div className="space-y-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 tracking-tight">{greeting}</h1>
              <p className="mt-1.5 text-sm text-neutral-500">{summary(stats, activeProject?.name)}</p>
            </div>
            <LivePulse />
          </div>

          <HomeNotice
            project={activeProject}
            securityMetrics={securityMetrics}
            emailVerificationRequired={Boolean(user?.emailVerificationRequired)}
            billingEnabled={Boolean(config?.features.billing.enabled)}
          />

          <StatCards stats={stats} securityMetrics={securityMetrics} />

          {/* A fixed row height, so it doesn't reflow as Quick start steps are completed; both cards scroll. */}
          {showQuickStart ? (
            <div className="grid grid-cols-1 gap-6 lg:h-[480px] lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)]">
              <QuickStart setupState={setupState} />
              <RecentActivity />
            </div>
          ) : (
            <RecentActivity />
          )}

          {activeProject && <ApiKeysSummary project={activeProject} />}
        </div>
      </DashboardLayout>
    </>
  );
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 23 || hour < 5) return 'Working late';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function summary(
  {isLoading, totalEmailsSent, totalContacts, openRate}: ReturnType<typeof useDashboardStats>,
  projectName: string | undefined,
): string {
  if (isLoading) return 'Catching up on the last 30 days.';
  if (totalEmailsSent === undefined || totalContacts === undefined || openRate === undefined) {
    return 'Couldn’t load the last 30 days. Refresh to try again.';
  }
  if (totalEmailsSent === 0) {
    return totalContacts === 0
      ? `${projectName ?? 'Your project'} is fresh. Time to send the first email.`
      : `${pluralize(totalContacts, 'contact')} ready. Time to send something.`;
  }
  const sent = `${projectName ?? 'You'} sent ${pluralize(totalEmailsSent, 'email')} in the last 30 days.`;
  if (openRate === null) return sent;
  if (openRate >= 40) return `${sent} Open rate is well above average.`;
  if (openRate >= 25) return `${sent} Open rate is healthy.`;
  return sent;
}

function LivePulse() {
  const {data} = useSWR<{count: number}>('/activity/recent-count?minutes=5', {
    refreshInterval: 30_000,
    revalidateOnFocus: false,
    dedupingInterval: 15_000,
  });
  const count = data?.count ?? 0;
  const isLive = count > 0;

  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700">
      <span className="relative flex h-2 w-2">
        {isLive && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        )}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${isLive ? 'bg-emerald-500' : 'bg-neutral-300'}`} />
      </span>
      <span className="tabular-nums">
        {isLive ? `${pluralize(count, 'event')} in the last 5 min` : 'Quiet right now'}
      </span>
    </div>
  );
}

/** A message for developers who open the console, once per visit. */
function useConsoleGreeting() {
  useEffect(() => {
    if (hasGreeted) return;
    hasGreeted = true;
    console.log(
      '%cPlunk%c  Built for developers who care about email.\nFound a rough edge? support@useplunk.com',
      'font: 600 14px ui-sans-serif, system-ui; color: #0a0a0a; background: #f5f5f5; padding: 2px 8px; border-radius: 4px;',
      'color: #525252; font: 12px ui-sans-serif, system-ui;',
    );
  }, []);
}
let hasGreeted = false;
