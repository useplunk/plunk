import type {Domain} from '@plunk/db';
import type {DomainDnsResponse} from '@plunk/types';
import {CircleAlert, CircleCheck, Clock, type LucideIcon, Mail, ShieldCheck} from 'lucide-react';

import {pluralize} from '../../lib/format';
import {countRecords} from '../domains/VerificationCheck';

import type {GuideStep, SetupProgress} from './paths';

export interface Guidance {
  icon: LucideIcon;
  tone: 'neutral' | 'problem' | 'waiting' | 'done';
  message: string;
  /** Left out when there is nothing to do but wait. */
  action?: {text: string; href: string; isOptional?: boolean};
}

interface Situation {
  steps: GuideStep[];
  latestEmailStatus: SetupProgress['latestEmailStatus'] | undefined;
  domains: Domain[] | undefined;
  dns: DomainDnsResponse | undefined;
  canManage: boolean;
}

/** The one thing to tell someone setting up a project: what is next, what is wrong, or what they wait for. */
export function guidance({steps, latestEmailStatus, domains, dns, canManage}: Situation): Guidance {
  const step = steps.find(({done}) => !done);
  if (!step) return {icon: CircleCheck, tone: 'done', message: 'You’re all set up.'};

  if (step.id === 'build') {
    // The AI app has started once there is a domain, and can't create anything before it is verified
    const domainStep = steps.find(({id, done}) => id === 'domain' && !done);
    if (domainStep && domains?.[0]) return domainGuidance(domainStep, {steps, domains, dns, canManage});
  }
  if (step.id === 'domain') return domainGuidance(step, {steps, domains, dns, canManage});
  if (step.id === 'send') return firstEmailGuidance(step, latestEmailStatus, domains);
  return {icon: step.icon, tone: 'neutral', message: step.message, action: {text: step.action, href: step.href}};
}

function domainGuidance(
  {message, action, href}: GuideStep,
  {steps, domains, dns, canManage}: Pick<Situation, 'steps' | 'domains' | 'dns' | 'canManage'>,
): Guidance {
  const domain = domains?.[0]?.domain;
  if (!domain) {
    if (!domains) return {icon: ShieldCheck, tone: 'neutral', message, action: {text: action, href}};
    if (!canManage) {
      return {
        icon: ShieldCheck,
        tone: 'neutral',
        message: 'An admin has to add a domain before this project can send.',
      };
    }
    return {
      icon: ShieldCheck,
      tone: 'neutral',
      message: 'Add your domain to start sending.',
      action: {text: 'Add domain', href},
    };
  }

  if (dns?.isReady) {
    // Something else on the path can be done in the meantime. The first email can't, before the domain is verified.
    const meanwhile = steps.find(({id, done}) => !done && id !== 'domain' && id !== 'send');
    return {
      icon: Clock,
      tone: 'waiting',
      message: `Your part is done. Amazon is confirming ${domain}, and we’ll email you.`,
      action: meanwhile && {text: meanwhile.action, href: meanwhile.href, isOptional: true},
    };
  }

  const {found, wrong, total} = countRecords(dns);
  if (wrong > 0) {
    return {
      icon: CircleAlert,
      tone: 'problem',
      message: `${pluralize(wrong, 'DNS record')} of ${domain} ${wrong === 1 ? 'needs' : 'need'} fixing.`,
      action: {text: 'See what’s wrong', href},
    };
  }
  return {
    icon: ShieldCheck,
    tone: 'neutral',
    message:
      found > 0
        ? `${found} of ${total} DNS records of ${domain} found. Add the rest to start sending.`
        : `Add the DNS records of ${domain} to start sending.`,
    action: {text: 'Show records', href},
  };
}

function firstEmailGuidance(
  {message, action, href}: GuideStep,
  status: Situation['latestEmailStatus'],
  domains: Domain[] | undefined,
): Guidance {
  switch (status) {
    case 'PENDING':
    case 'SENDING':
      return {icon: Clock, tone: 'waiting', message: 'Your first email is on its way.'};
    case 'BOUNCED':
      return {
        icon: CircleAlert,
        tone: 'problem',
        message: 'Your first email bounced.',
        action: {text: 'Try again', href},
      };
    case 'FAILED':
      return {
        icon: CircleAlert,
        tone: 'problem',
        message: 'Your first email couldn’t be sent.',
        action: {text: 'Try again', href},
      };
    default: {
      const domain = domains?.find(({verified}) => verified)?.domain;
      return {
        icon: Mail,
        tone: 'neutral',
        message: domain ? `${domain} is verified. Your first email is written and ready.` : message,
        action: {text: action, href},
      };
    }
  }
}
