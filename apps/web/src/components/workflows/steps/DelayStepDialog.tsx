import {Label} from '@plunk/ui';
import {useState} from 'react';

import {stepConfig} from '../../../lib/workflowGraph';

import {type Duration, durationAmount, DurationInput, durationProblem, isDurationUnit} from './DurationInput';
import {StepDialog, type StepDialogProps} from './StepDialog';

export function DelayStepDialog(props: StepDialogProps) {
  const saved = stepConfig(props.step);
  const [delay, setDelay] = useState<Duration>({
    amount: String(saved.amount ?? '24'),
    unit: isDurationUnit(saved.unit) ? saved.unit : 'hours',
  });

  return (
    <StepDialog {...props} config={{amount: durationAmount(delay), unit: delay.unit}} problem={durationProblem(delay)}>
      <div>
        <Label htmlFor="editDelayAmount">Wait for</Label>
        <DurationInput id="editDelayAmount" value={delay} onChange={setDelay} min={1} required />
      </div>
    </StepDialog>
  );
}
