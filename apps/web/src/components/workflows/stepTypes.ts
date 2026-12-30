import type {WorkflowStep} from '@plunk/db';
import {Clock, Hourglass, LogOut, type LucideIcon, Mail, Split, UserCog, Webhook, Zap} from 'lucide-react';

import {ink, tint} from '../../lib/tone';

export type StepType = WorkflowStep['type'];

interface StepTypeInfo {
  label: string;
  description: string;
  icon: LucideIcon;
  color: string;
  background: string;
}

/** How each step type looks and reads, wherever steps are shown. */
export const STEP_TYPES: Record<StepType, StepTypeInfo> = {
  TRIGGER: {
    label: 'Trigger',
    description: 'Starts the workflow when a specific event is received.',
    icon: Zap,
    color: ink('#9333ea'),
    background: tint('#9333ea', '#f3e8ff'),
  },
  SEND_EMAIL: {
    label: 'Send email',
    description: 'Sends an email to the contact using a template you choose.',
    icon: Mail,
    color: ink('#2563eb'),
    background: tint('#2563eb', '#dbeafe'),
  },
  DELAY: {
    label: 'Delay',
    description: 'Pauses the workflow for a set amount of time before continuing.',
    icon: Clock,
    color: ink('#ea580c'),
    background: tint('#ea580c', '#ffedd5'),
  },
  WAIT_FOR_EVENT: {
    label: 'Wait for event',
    description: 'Waits until the contact triggers a specific event, then continues.',
    icon: Hourglass,
    color: ink('#ca8a04'),
    background: tint('#ca8a04', '#fef3c7'),
  },
  CONDITION: {
    label: 'Condition',
    description: 'Splits the flow based on contact data — each path leads to different steps.',
    icon: Split,
    color: ink('#9333ea'),
    background: tint('#9333ea', '#f3e8ff'),
  },
  WEBHOOK: {
    label: 'Webhook',
    description: "Makes an HTTP request to an external URL with the contact's data.",
    icon: Webhook,
    color: ink('#16a34a'),
    background: tint('#16a34a', '#dcfce7'),
  },
  UPDATE_CONTACT: {
    label: 'Update contact',
    description: "Sets or updates fields on the contact's profile.",
    icon: UserCog,
    color: ink('#4f46e5'),
    background: tint('#4f46e5', '#e0e7ff'),
  },
  EXIT: {
    label: 'Exit',
    description: 'Ends the workflow for the contact.',
    icon: LogOut,
    color: ink('#dc2626'),
    background: tint('#dc2626', '#fee2e2'),
  },
};

/** The types a user can add. The trigger comes with the workflow. */
export const ADDABLE_STEP_TYPES = (Object.keys(STEP_TYPES) as StepType[]).filter(type => type !== 'TRIGGER');
