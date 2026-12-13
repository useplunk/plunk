import {Label, RadioGroup, RadioGroupItem} from '@plunk/ui';
import {useState} from 'react';

import type {CustomData} from '../../../lib/customData';
import {stepConfig} from '../../../lib/workflowGraph';
import {KeyValueEditor} from '../../KeyValueEditor';

import {StepDialog, type StepDialogProps} from './StepDialog';

type SubscriptionAction = 'none' | 'subscribe' | 'unsubscribe';

const SUBSCRIPTION_OPTIONS: Array<{value: SubscriptionAction; label: string; description: string}> = [
  {value: 'none', label: 'Leave as is', description: "Don't change the contact's subscription state."},
  {value: 'subscribe', label: 'Subscribe', description: 'Mark the contact as subscribed.'},
  {value: 'unsubscribe', label: 'Unsubscribe', description: 'Mark the contact as unsubscribed.'},
];

export function UpdateContactStepDialog(props: StepDialogProps) {
  const saved = stepConfig(props.step);
  const [updates, setUpdates] = useState<CustomData>((saved.updates ?? {}) as CustomData);
  const [subscriptionAction, setSubscriptionAction] = useState<SubscriptionAction>(
    SUBSCRIPTION_OPTIONS.find(option => option.value === saved.subscriptionAction)?.value ?? 'none',
  );

  return (
    <StepDialog
      {...props}
      config={{updates, subscriptionAction}}
      problem={
        Object.keys(updates).length === 0 &&
        subscriptionAction === 'none' &&
        'Add at least one field to update or choose a subscription action'
      }
    >
      <div className="space-y-2">
        <Label>Subscription state</Label>
        <RadioGroup
          value={subscriptionAction}
          onValueChange={value => setSubscriptionAction(value as SubscriptionAction)}
          className="gap-2"
        >
          {SUBSCRIPTION_OPTIONS.map(option => (
            <label
              key={option.value}
              htmlFor={`subscriptionAction-${option.value}`}
              className="flex items-start gap-3 rounded-md border border-neutral-200 p-3 cursor-pointer hover:bg-neutral-50"
            >
              <RadioGroupItem id={`subscriptionAction-${option.value}`} value={option.value} className="mt-0.5" />
              <div className="space-y-0.5">
                <div className="text-sm font-medium text-neutral-900">{option.label}</div>
                <div className="text-xs text-neutral-500">{option.description}</div>
              </div>
            </label>
          ))}
        </RadioGroup>
      </div>

      <KeyValueEditor initialData={updates} onChange={setUpdates} />
    </StepDialog>
  );
}
