import {durationToMs} from '@plunk/shared';
import {Label} from '@plunk/ui';
import {useState} from 'react';

import {stepConfig} from '../../../lib/workflowGraph';
import {EventNameInput} from '../EventNameInput';

import {type Duration, durationAmount, DurationInput, durationProblem} from './DurationInput';
import {StepDialog, type StepDialogProps} from './StepDialog';

const DAY_SECONDS = 86400;

/** The largest unit that holds the timeout exactly; minutes otherwise. */
function timeoutOf(seconds: number): Duration {
  const unit =
    (['days', 'hours'] as const).find(candidate => seconds % (durationToMs(1, candidate) / 1000) === 0) ?? 'minutes';
  return {amount: String(Math.round(seconds / (durationToMs(1, unit) / 1000))), unit};
}

export function WaitForEventStepDialog(props: StepDialogProps) {
  const saved = stepConfig(props.step);
  const [eventName, setEventName] = useState(String(saved.eventName ?? ''));
  // A saved 0 means no time limit and stays 0; a new step proposes one day
  const [timeout, setTimeout] = useState(() =>
    timeoutOf(saved.timeout === 0 ? 0 : Number(saved.timeout) || DAY_SECONDS),
  );

  return (
    <StepDialog
      {...props}
      config={{eventName: eventName.trim(), timeout: durationToMs(durationAmount(timeout), timeout.unit) / 1000}}
      problem={!eventName.trim() ? 'Event name is required' : durationProblem(timeout)}
    >
      <div className="space-y-4">
        <div>
          <Label htmlFor="editEventName">Event name</Label>
          <div className="mt-1.5">
            <EventNameInput
              id="editEventName"
              value={eventName}
              onChange={setEventName}
              placeholder="e.g., email.click, user.upgraded"
            />
          </div>
        </div>

        <div>
          <Label htmlFor="editEventTimeoutAmount">Timeout (optional)</Label>
          <DurationInput id="editEventTimeoutAmount" value={timeout} onChange={setTimeout} min={0} />
          <p className="text-xs text-neutral-500 mt-1.5">
            If not received, the workflow continues after this time. Set it to 0 to wait until the event arrives, with
            no time limit; until then the execution stays active.
          </p>
        </div>
      </div>
    </StepDialog>
  );
}
