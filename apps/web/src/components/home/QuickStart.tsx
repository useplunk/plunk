import type {ProjectSetupState} from '@plunk/types';
import {Button, Card, CardContent, CardHeader, CardTitle, Skeleton} from '@plunk/ui';
import dayjs from 'dayjs';
import {
  BookOpen,
  Check,
  CheckCircle2,
  CreditCard,
  type LucideIcon,
  Mail,
  Megaphone,
  MessageCircle,
  ShieldCheck,
  Users,
  Workflow,
} from 'lucide-react';
import Link from 'next/link';

import {LANDING_URI, WIKI_URI} from '../../lib/constants';
import {useConfig} from '../../lib/hooks/useConfig';
import {useCopy} from '../../lib/hooks/useCopy';
import {CopiedSwap} from '../CopiedSwap';

/** After this long without a campaign, the card suggests sending one. */
const QUIET_DAYS = 30;

const SHOWN = 3;

interface Suggestion {
  icon: LucideIcon;
  title: string;
  description: string;
  href: string;
  action: string;
}

/** What this project could do next, most important first. Empty once it's up and running. */
function suggestions(setup: ProjectSetupState, billingEnabled: boolean): Suggestion[] {
  const hasContacts = setup.contactCount > 0;
  const quietDays = setup.lastCampaignSentAt === null ? null : dayjs().diff(setup.lastCampaignSentAt, 'day');
  const isRunning = setup.hasVerifiedDomain && hasContacts && quietDays !== null && quietDays <= QUIET_DAYS;
  if (isRunning) return [];

  const all: (Suggestion | false)[] = [
    !setup.hasVerifiedDomain && {
      icon: ShieldCheck,
      title: 'Verify your domain',
      description: 'Unverified domains land in spam.',
      href: '/settings?tab=domains',
      action: 'Add domain',
    },
    setup.hasVerifiedDomain &&
      setup.latestEmailStatus === null && {
        icon: Mail,
        title: 'Send your first email',
        description: 'It’s written already. Send it to yourself.',
        href: '/onboarding/send',
        action: 'Send email',
      },
    !hasContacts && {
      icon: Users,
      title: 'Add your first contacts',
      description: 'Import a CSV or add them through the API.',
      href: '/contacts',
      action: 'Add contacts',
    },
    hasContacts &&
      quietDays === null && {
        icon: Megaphone,
        title: 'Send your first campaign',
        description: 'Write it, preview it, send it.',
        href: '/campaigns',
        action: 'Create campaign',
      },
    hasContacts &&
      !setup.hasEnabledWorkflow && {
        icon: Workflow,
        title: 'Set up automation',
        description: 'Send email automatically when contacts trigger an event.',
        href: '/workflows',
        action: 'Create workflow',
      },
    billingEnabled &&
      !setup.hasSubscription && {
        icon: CreditCard,
        title: 'Upgrade your plan',
        description: 'Remove Plunk branding from your emails.',
        href: '/settings?tab=billing',
        action: 'Upgrade',
      },
    quietDays !== null &&
      quietDays > QUIET_DAYS && {
        icon: Megaphone,
        title: 'Re-engage your contacts',
        description: `${quietDays} days since your last campaign.`,
        href: '/campaigns',
        action: 'Create campaign',
      },
  ];
  return all.filter(suggestion => suggestion !== false).slice(0, SHOWN);
}

export function QuickStart({setupState}: {setupState: ProjectSetupState | undefined}) {
  const {data: config} = useConfig();
  const steps = setupState && suggestions(setupState, config?.features.billing.enabled ?? false);

  return (
    <Card className="flex flex-col h-full">
      <CardHeader>
        <CardTitle>Quick start</CardTitle>
      </CardHeader>
      <CardContent className="flex-1 min-h-0 overflow-y-auto">
        <div className="space-y-3">
          {!steps ? (
            [0, 1, 2].map(i => (
              <div key={i} className="flex items-start gap-4 p-4 rounded-lg border border-neutral-200 bg-neutral-50/50">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <div className="flex-1 space-y-2 pt-1">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
                <Skeleton className="h-9 w-20 rounded-lg" />
              </div>
            ))
          ) : steps.length === 0 ? (
            <AllSet />
          ) : (
            steps.map(step => (
              <div
                key={step.title}
                className="flex items-start gap-4 p-4 rounded-lg border border-neutral-200 bg-neutral-50/50 hover:bg-hover hover:border-neutral-300 transition-colors duration-200"
              >
                <div className="h-10 w-10 rounded-lg bg-white border border-neutral-200 flex items-center justify-center flex-shrink-0">
                  <step.icon className="h-5 w-5 text-neutral-600" />
                </div>
                <div className="flex-1 min-w-0 pt-0.5">
                  <p className="mb-1 text-sm font-semibold text-neutral-900">{step.title}</p>
                  <p className="text-xs text-neutral-600 leading-relaxed">{step.description}</p>
                </div>
                <Button asChild size="sm" className="flex-shrink-0">
                  <Link href={step.href}>{step.action}</Link>
                </Button>
              </div>
            ))
          )}
        </div>
      </CardContent>
      <HelpResources />
    </Card>
  );
}

function AllSet() {
  return (
    <div className="flex items-start gap-4 p-4 rounded-lg border border-neutral-200 bg-neutral-50/50">
      <div className="h-10 w-10 rounded-lg bg-white border border-neutral-200 flex items-center justify-center flex-shrink-0">
        <CheckCircle2 className="h-5 w-5 text-green-600" />
      </div>
      <div className="flex-1 pt-0.5">
        <p className="mb-1 text-sm font-semibold text-neutral-900">All set!</p>
        <p className="text-xs text-neutral-600 leading-relaxed">
          Domain verified, contacts imported, campaigns running.
        </p>
      </div>
    </div>
  );
}

function HelpResources() {
  const {copied, copy} = useCopy();

  return (
    <div className="px-6 pb-6 pt-4 border-t border-neutral-200">
      <p className="text-xs font-medium text-neutral-500 mb-3">Need help?</p>
      <div className="flex flex-col sm:flex-row gap-2">
        <Button asChild variant="outline" size="sm" className="flex-1">
          <Link href={WIKI_URI} target="_blank">
            <BookOpen />
            Documentation
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm" className="flex-1">
          <Link href={`${LANDING_URI}/discord`} target="_blank">
            <MessageCircle />
            Join Discord
          </Link>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1 overflow-hidden"
          onClick={() => void copy('support@useplunk.com')}
        >
          <CopiedSwap
            copied={copied}
            idle={
              <span className="flex items-center gap-1.5">
                <Mail />
                Email support
              </span>
            }
            done={
              <span className="flex items-center gap-1.5 text-green-600">
                <Check />
                Copied!
              </span>
            }
          />
        </Button>
      </div>
    </div>
  );
}
