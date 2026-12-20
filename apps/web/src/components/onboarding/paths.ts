import type {ProjectSetupState} from '@plunk/types';
import {
  Code2,
  FileText,
  KeyRound,
  type LucideIcon,
  Mail,
  Megaphone,
  ShieldCheck,
  Users,
  Workflow,
  Zap,
} from 'lucide-react';

import type {OnboardingPath} from '../../lib/hooks/useOnboardingPath';

export interface SetupStep {
  id: string;
  icon: LucideIcon;
  title: string;
  description: string;
  required?: boolean;
  /** Where the step is done. Without one, the onboarding page shows what it needs itself. */
  action?: {text: string; href: string};
  /** The step in the banner that stays above the dashboard, for the ones that belong there. */
  banner?: {
    title: string;
    /** Where the step is done, when that isn't `action`. */
    href?: string;
    /** Left out when the API doesn't say. */
    isDone?: (setup: ProjectSetupState) => boolean;
  };
}

interface PathDefinition {
  icon: LucideIcon;
  /** The card that offers this path. */
  title: string;
  description: string;
  duration: string;
  /** The path's own page. */
  page: {title: string; intro: string};
  steps: SetupStep[];
}

const VERIFY_DOMAIN: SetupStep = {
  id: 'domain',
  icon: ShieldCheck,
  title: 'Verify your sender domain',
  description: 'Emails go out from a domain you own. Three DNS records and you’re set.',
  required: true,
  action: {text: 'Verify domain', href: '/settings?tab=domains'},
  banner: {title: 'Verify your domain', isDone: setup => setup.hasVerifiedDomain},
};

/** The three ways to set up a project, for the page that offers them, their own pages and the banner. */
export const ONBOARDING: Record<OnboardingPath, PathDefinition> = {
  developer: {
    icon: Code2,
    title: 'Send transactional emails',
    description: 'Wire Plunk into your app for password resets, receipts, and notifications.',
    duration: '~1 minute',
    page: {
      title: 'Send your first email',
      intro: 'Three steps to your first send. Start with your domain so emails actually reach the inbox.',
    },
    steps: [
      VERIFY_DOMAIN,
      {
        id: 'key',
        icon: KeyRound,
        title: 'Create a secret key',
        description: 'It’s shown once. Add it to your server environment and never expose it in client-side code.',
      },
      {
        id: 'send',
        icon: Mail,
        title: 'Send your first email',
        description: 'One API call. Pick your language and drop it into your app.',
        banner: {title: 'Send your first email', href: '/onboarding/developer'},
      },
    ],
  },
  marketing: {
    icon: Megaphone,
    title: 'Run email campaigns',
    description: 'Import contacts, draft campaigns, and broadcast to your audience.',
    duration: '~5 minutes',
    page: {
      title: 'Set up for campaigns',
      intro: 'Three steps to your first broadcast. Start anywhere — you can come back to finish the rest.',
    },
    steps: [
      VERIFY_DOMAIN,
      {
        id: 'contacts',
        icon: Users,
        title: 'Add your contacts',
        description: 'Import a CSV, paste a list, or sync contacts from your app.',
        action: {text: 'Add contacts', href: '/contacts'},
        banner: {title: 'Add contacts', isDone: setup => setup.contactCount > 0},
      },
      {
        id: 'campaign',
        icon: Megaphone,
        title: 'Draft your first campaign',
        description: 'Compose in the editor, preview, and schedule — or send when you are ready.',
        action: {text: 'Draft campaign', href: '/campaigns/create'},
        banner: {title: 'Draft your first campaign', isDone: setup => setup.lastCampaignSentAt !== null},
      },
    ],
  },
  workflows: {
    icon: Workflow,
    title: 'Automate with workflows',
    description: 'Trigger emails from events in your app — onboarding, retention, receipts.',
    duration: '~5 minutes',
    page: {
      title: 'Automate with workflows',
      intro: 'Four steps to your first automated email. Start with your domain so emails actually reach the inbox.',
    },
    steps: [
      VERIFY_DOMAIN,
      {
        id: 'track',
        icon: Zap,
        title: 'Fire events from your app',
        description: 'Call /v1/track whenever something interesting happens. Workflows listen and respond.',
        banner: {title: 'Fire your first event', href: '/onboarding/workflows'},
      },
      {
        id: 'template',
        icon: FileText,
        title: 'Create an email template',
        description: 'Design the email your workflow will send — drag blocks or write HTML.',
        action: {text: 'Create template', href: '/templates/create'},
        banner: {title: 'Create a template'},
      },
      {
        id: 'workflow',
        icon: Workflow,
        title: 'Build your first workflow',
        description: 'Pick a trigger event, attach your template, chain delays, hit publish.',
        action: {text: 'Open workflow builder', href: '/workflows'},
        banner: {title: 'Build a workflow', isDone: setup => setup.hasEnabledWorkflow},
      },
    ],
  },
};
