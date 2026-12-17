import {Label, Select, SelectContent, SelectItemWithDescription, SelectTrigger, SelectValue} from '@plunk/ui';
import {useState} from 'react';

import {stepConfig} from '../../../lib/workflowGraph';

import {StepDialog, type StepDialogProps} from './StepDialog';

const REASONS = [
  {value: 'completed', title: 'Completed', description: 'Contact reached the end of the workflow'},
  {value: 'unsubscribed', title: 'Unsubscribed', description: 'Contact unsubscribed from communications'},
  {value: 'not_eligible', title: 'Not eligible', description: "Contact doesn't meet the required criteria"},
  {value: 'opted_out', title: 'Opted out', description: 'Contact opted out of this workflow'},
  {value: 'goal_achieved', title: 'Goal achieved', description: 'Workflow goal was met before completion'},
  {value: 'duplicate', title: 'Duplicate', description: 'Contact was already in this workflow'},
  {value: 'error', title: 'Error', description: 'A technical issue occurred'},
  {value: 'other', title: 'Other', description: 'Custom or unlisted reason'},
];

export function ExitStepDialog(props: StepDialogProps) {
  const [reason, setReason] = useState(String(stepConfig(props.step).reason ?? 'completed'));

  return (
    <StepDialog {...props} config={{reason}}>
      <div>
        <Label htmlFor="editExitReason">Exit reason (optional)</Label>
        <Select value={reason} onValueChange={setReason}>
          <SelectTrigger id="editExitReason" className="mt-1.5">
            <SelectValue placeholder="Select exit reason…" />
          </SelectTrigger>
          <SelectContent>
            {REASONS.map(option => (
              <SelectItemWithDescription key={option.value} {...option} />
            ))}
          </SelectContent>
        </Select>
      </div>
    </StepDialog>
  );
}
