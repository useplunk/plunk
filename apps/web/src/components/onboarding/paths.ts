import type {ProjectSetupState} from '@plunk/types';
import {
  Bot,
  Code2,
  FileText,
  KeyRound,
  type LucideIcon,
  Mail,
  Megaphone,
  Plug,
  ShieldCheck,
  Users,
  Workflow,
  Zap,
} from 'lucide-react';

import type {OnboardingPath} from '../../lib/hooks/useOnboardingPath';

/** What the steps are ticked off by. */
export type SetupProgress = ProjectSetupState & {hasTrackedEvent: boolean; hasConnectedApp: boolean};

export interface SetupStep {
  id: string;
  icon: LucideIcon;
  title: string;
  description: string;
  required?: boolean;
  /** Where the step is done. Without one, the onboarding page shows what it needs itself. */
  action?: {text: string; href: string};
  /** The step in the guide above the dashboard, for the ones that can be followed from there. */
  guide?: {
    title: string;
    /** What to do, and what for, once this is the next step. The domain and the first email say more themselves. */
    message: string;
    action: string;
    isDone: (progress: SetupProgress) => boolean;
  };
}

interface PathDefinition {
  icon: LucideIcon;
  /** The card that offers this path. */
  title: string;
  description: string;
  /** The path's own page. */
  page: {title: string; intro: string};
  steps: SetupStep[];
}

const VERIFY_DOMAIN: SetupStep = {
  id: 'domain',
  icon: ShieldCheck,
  title: 'Add your sending domain',
  description: 'Emails go out from a domain you own. Three DNS records prove it’s yours.',
  required: true,
  guide: {
    title: 'Verify your domain',
    message: 'Verify your domain to start sending.',
    action: 'Verify domain',
    isDone: ({hasVerifiedDomain}) => hasVerifiedDomain,
  },
};

const SEND_FIRST_EMAIL: SetupStep = {
  id: 'send',
  icon: Mail,
  title: 'Send your first email',
  description: 'It’s written already. Send it to yourself and see it arrive.',
  guide: {
    title: 'Send your first email',
    message: 'Send your first email. It’s written already.',
    action: 'Send first email',
    isDone: ({hasSentEmail}) => hasSentEmail,
  },
};

/** The ways to set up a project, for the page that offers them, their own pages and the guide. */
export const ONBOARDING: Record<OnboardingPath, PathDefinition> = {
  developer: {
    icon: Code2,
    title: 'Send transactional emails',
    description: 'Wire Plunk into your app for password resets, receipts, and notifications.',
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
      SEND_FIRST_EMAIL,
    ],
  },
  marketing: {
    icon: Megaphone,
    title: 'Run email campaigns',
    description: 'Import contacts, draft campaigns, and broadcast to your audience.',
    page: {
      title: 'Set up for campaigns',
      intro: 'Four steps to your first broadcast. Start anywhere — you can come back to finish the rest.',
    },
    steps: [
      VERIFY_DOMAIN,
      SEND_FIRST_EMAIL,
      {
        id: 'contacts',
        icon: Users,
        title: 'Add your contacts',
        description: 'Import a CSV, paste a list, or sync contacts from your app.',
        action: {text: 'Add contacts', href: '/contacts'},
        guide: {
          title: 'Add your contacts',
          message: 'Add the contacts you want to reach.',
          action: 'Add contacts',
          isDone: ({contactCount}) => contactCount > 0,
        },
      },
      {
        id: 'campaign',
        icon: Megaphone,
        title: 'Draft your first campaign',
        description: 'Compose in the editor, preview, and schedule — or send when you are ready.',
        action: {text: 'Draft campaign', href: '/campaigns/create'},
        guide: {
          title: 'Send your first campaign',
          message: 'Write your first campaign and send it to your contacts.',
          action: 'Create campaign',
          isDone: ({lastCampaignSentAt}) => lastCampaignSentAt !== null,
        },
      },
    ],
  },
  workflows: {
    icon: Workflow,
    title: 'Automate with workflows',
    description: 'Trigger emails from events in your app — onboarding, retention, receipts.',
    page: {
      title: 'Automate with workflows',
      intro: 'Five steps to your first automated email. Start with your domain so emails actually reach the inbox.',
    },
    steps: [
      VERIFY_DOMAIN,
      SEND_FIRST_EMAIL,
      {
        id: 'track',
        icon: Zap,
        title: 'Fire events from your app',
        description: 'Call /v1/track whenever something interesting happens. Workflows listen and respond.',
        guide: {
          title: 'Send an event from your app',
          message: 'Send an event from your app, so a workflow can respond to it.',
          action: 'See the code',
          isDone: ({hasTrackedEvent}) => hasTrackedEvent,
        },
      },
      {
        id: 'template',
        icon: FileText,
        title: 'Create an email template',
        description: 'Design the email your workflow will send — drag blocks or write HTML.',
        action: {text: 'Create template', href: '/templates/create'},
        guide: {
          title: 'Create an email template',
          message: 'Create the email your workflow will send.',
          action: 'Create template',
          isDone: ({hasTemplate}) => hasTemplate,
        },
      },
      {
        id: 'workflow',
        icon: Workflow,
        title: 'Build your first workflow',
        description: 'Pick a trigger event, attach your template, chain delays, hit publish.',
        action: {text: 'Open workflow builder', href: '/workflows'},
        guide: {
          title: 'Turn on your first workflow',
          message: 'Build your first workflow and turn it on.',
          action: 'Build workflow',
          isDone: ({hasEnabledWorkflow}) => hasEnabledWorkflow,
        },
      },
    ],
  },
  agent: {
    icon: Bot,
    title: 'Let your AI app set it up',
    description:
      'Connect Claude, ChatGPT, Cursor or another AI app and tell it what you need. It writes the emails and builds the workflows, and you decide what goes out.',
    page: {
      title: 'Set up with your AI app',
      intro: 'Connect it once, then give it one prompt. Nothing is sent until you say so.',
    },
    steps: [
      {
        id: 'connect',
        icon: Plug,
        title: 'Connect your AI app',
        description: 'Sign in to Plunk from the app you already use. You don’t need an API key.',
        guide: {
          title: 'Connect your AI app',
          message: 'Connect your AI app, so it can set up Plunk for you.',
          action: 'Connect app',
          // Disconnecting it afterwards doesn't undo the setup
          isDone: ({hasConnectedApp, hasContent}) => hasConnectedApp || hasContent,
        },
      },
      {
        id: 'build',
        icon: Bot,
        title: 'Tell it what to set up',
        description: 'Choose what you need and paste the prompt in your app. It starts with your domain.',
        guide: {
          title: 'Tell your app what to set up',
          message: 'Tell your AI app what to set up. The prompt is ready.',
          action: 'Get the prompt',
          isDone: ({hasContent}) => hasContent,
        },
      },
      {
        ...VERIFY_DOMAIN,
        title: 'Verify your sending domain',
        description: 'Your app adds it and gives you three DNS records, which show up here too. Or add it here yourself.',
      },
      SEND_FIRST_EMAIL,
    ],
  },
};

export interface GuideStep {
  id: string;
  icon: LucideIcon;
  title: string;
  message: string;
  action: string;
  href: string;
  done: boolean;
}

/** Where the two steps every project needs are done when no path was chosen on this device. */
const WITHOUT_PATH: [SetupStep, string][] = [
  [VERIFY_DOMAIN, '/settings?tab=domains'],
  [SEND_FIRST_EMAIL, '/onboarding/send'],
];

export function guideSteps(path: OnboardingPath | null, progress: SetupProgress): GuideStep[] {
  const steps: [SetupStep, string][] = path
    ? ONBOARDING[path].steps.map(step => [step, step.action?.href ?? `/onboarding/${path}#${step.id}`])
    : WITHOUT_PATH;

  return steps.flatMap(([{id, icon, guide}, href]) => {
    if (!guide) return [];
    const {isDone, ...text} = guide;
    return [{id, icon, ...text, href, done: isDone(progress)}];
  });
}
