import {DURATION_UNITS, durationToMs, type DurationUnit} from '@plunk/shared';
import {Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@plunk/ui';

import {DURATION_UNIT_OPTIONS} from '../../../lib/conditionOperators';

/** A duration being typed. The amount stays text so it can be emptied while editing. */
export interface Duration {
  amount: string;
  unit: DurationUnit;
}

/** The longest the API lets a step wait. */
const MAX_DAYS = 365;
const maxAmount = (unit: DurationUnit) => durationToMs(MAX_DAYS, 'days') / durationToMs(1, unit);

export const isDurationUnit = (value: unknown): value is DurationUnit =>
  (DURATION_UNITS as readonly unknown[]).includes(value);

export const durationAmount = (duration: Duration) => parseInt(duration.amount, 10) || 0;

export function durationProblem(duration: Duration): string | null {
  return durationAmount(duration) > maxAmount(duration.unit) ? `This can't be longer than ${MAX_DAYS} days` : null;
}

export function DurationInput({
  id,
  value,
  onChange,
  min,
  required,
}: {
  id: string;
  value: Duration;
  onChange: (duration: Duration) => void;
  min: number;
  required?: boolean;
}) {
  return (
    <div className="flex gap-2 mt-1.5">
      <Input
        id={id}
        type="number"
        value={value.amount}
        onChange={e => onChange({...value, amount: e.target.value})}
        required={required}
        min={min}
        max={maxAmount(value.unit)}
        className="flex-1"
      />
      <Select value={value.unit} onValueChange={(unit: DurationUnit) => onChange({...value, unit})}>
        <SelectTrigger className="w-[120px]" aria-label="Unit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {DURATION_UNIT_OPTIONS.map(unit => (
            <SelectItem key={unit.value} value={unit.value}>
              {unit.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
