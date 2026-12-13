import type {ComponentType} from 'react';

import type {StepType} from '../stepTypes';

import {ConditionStepDialog} from './ConditionStepDialog';
import {DelayStepDialog} from './DelayStepDialog';
import {ExitStepDialog} from './ExitStepDialog';
import {SendEmailStepDialog} from './SendEmailStepDialog';
import type {StepDialogProps} from './StepDialog';
import {UpdateContactStepDialog} from './UpdateContactStepDialog';
import {WaitForEventStepDialog} from './WaitForEventStepDialog';
import {WebhookStepDialog} from './WebhookStepDialog';

/** The trigger has none: it is edited with the workflow's own settings. */
const DIALOGS: Record<Exclude<StepType, 'TRIGGER'>, ComponentType<StepDialogProps>> = {
  SEND_EMAIL: SendEmailStepDialog,
  DELAY: DelayStepDialog,
  CONDITION: ConditionStepDialog,
  WAIT_FOR_EVENT: WaitForEventStepDialog,
  WEBHOOK: WebhookStepDialog,
  UPDATE_CONTACT: UpdateContactStepDialog,
  EXIT: ExitStepDialog,
};

export function EditStepDialog(props: StepDialogProps) {
  if (props.step.type === 'TRIGGER') return null;
  const StepTypeDialog = DIALOGS[props.step.type];
  return <StepTypeDialog {...props} />;
}
