import type {WorkflowStep} from '@plunk/db';
import {Clock, GitBranch, LogOut, type LucideIcon, Mail, UserCog, Webhook} from 'lucide-react';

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
    icon: GitBranch,
    color: '#9333ea',
    background: '#f3e8ff',
  },
  SEND_EMAIL: {
    label: 'Send email',
    description: 'Sends an email to the contact using a template you choose.',
    icon: Mail,
    color: '#2563eb',
    background: '#dbeafe',
  },
  DELAY: {
    label: 'Delay',
    description: 'Pauses the workflow for a set amount of time before continuing.',
    icon: Clock,
    color: '#ea580c',
    background: '#ffedd5',
  },
  WAIT_FOR_EVENT: {
    label: 'Wait for event',
    description: 'Waits until the contact triggers a specific event, then continues.',
    icon: Clock,
    color: '#ca8a04',
    background: '#fef3c7',
  },
  CONDITION: {
    label: 'Condition',
    description: 'Splits the flow based on contact data — each path leads to different steps.',
    icon: GitBranch,
    color: '#9333ea',
    background: '#f3e8ff',
  },
  WEBHOOK: {
    label: 'Webhook',
    description: "Makes an HTTP request to an external URL with the contact's data.",
    icon: Webhook,
    color: '#16a34a',
    background: '#dcfce7',
  },
  UPDATE_CONTACT: {
    label: 'Update contact',
    description: "Sets or updates fields on the contact's profile.",
    icon: UserCog,
    color: '#4f46e5',
    background: '#e0e7ff',
  },
  EXIT: {
    label: 'Exit',
    description: 'Ends the workflow for the contact.',
    icon: LogOut,
    color: '#dc2626',
    background: '#fee2e2',
  },
};

/** The types a user can add. The trigger comes with the workflow. */
export const ADDABLE_STEP_TYPES = (Object.keys(STEP_TYPES) as StepType[]).filter(type => type !== 'TRIGGER');
