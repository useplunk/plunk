import type {Project} from '@plunk/db';

interface DisabledProject {
  /** What happened and what ends it. */
  body: string;
  action: string;
  settingsTab: 'billing' | 'security';
}

const REASONS: Partial<Record<NonNullable<Project['disabledReason']>, DisabledProject>> = {
  PAYMENT_FAILED: {
    body: 'Your last payment didn’t go through. Add a working card and we’ll retry the payment straight away. Sending resumes once it’s paid.',
    action: 'Update card',
    settingsTab: 'billing',
  },
  CARD_VERIFICATION_FAILED: {
    body: 'Your card declined the charge we use to confirm it supports monthly billing. Add a standard credit or debit card (prepaid cards aren’t supported) and we’ll verify it straight away.',
    action: 'Update card',
    settingsTab: 'billing',
  },
  CARD_VERIFICATION_REQUIRED: {
    body: 'Your bank didn’t approve the charge we use to confirm your card supports monthly billing. Add your card again, or a different one, and we’ll verify it straight away.',
    action: 'Update card',
    settingsTab: 'billing',
  },
  EMAIL_REPUTATION: {
    body: 'Your bounce or complaint rate got too high. Clean your contact list, then contact support to re-enable sending.',
    action: 'Review deliverability',
    settingsTab: 'security',
  },
  PHISHING_DETECTED: {
    body: 'A recent email was flagged as possible phishing. Contact support to review it and re-enable sending.',
    action: 'View details',
    settingsTab: 'security',
  },
  COLD_OUTREACH: {
    body: 'A recent email looked like cold email, which our terms don’t allow. Contact support to review it and re-enable sending.',
    action: 'View details',
    settingsTab: 'security',
  },
};

const UNKNOWN: DisabledProject = {
  body: 'Contact support to find out why and to re-enable sending.',
  action: 'View details',
  settingsTab: 'security',
};

/** Why a disabled project can't send, and where its owner goes to fix that. */
export function disabledProject(reason: Project['disabledReason'] | undefined): DisabledProject {
  return (reason && REASONS[reason]) || UNKNOWN;
}
