import {cn} from '@plunk/ui';

export interface Choice<T extends string> {
  value: T;
  title: string;
  description: string;
}

/** A short list to pick one from, each with a line of explanation. */
export function ChoiceCards<T extends string>({
  name,
  label,
  choices,
  value,
  onChange,
  disabled = false,
}: {
  name: string;
  label: string;
  choices: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2">
      {choices.map(choice => {
        const selected = value === choice.value;
        return (
          <label
            key={choice.value}
            className={cn(
              'flex items-start gap-3 rounded-lg border px-3.5 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-neutral-900',
              selected ? 'border-neutral-900 bg-hover' : 'border-neutral-200',
              disabled ? 'opacity-60' : 'cursor-pointer',
              !selected && !disabled && 'hover:border-neutral-300 hover:bg-hover',
            )}
          >
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={selected}
              disabled={disabled}
              onChange={() => onChange(choice.value)}
              className="sr-only"
            />
            <span
              aria-hidden
              className={cn(
                'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors',
                selected ? 'border-neutral-900 bg-neutral-900' : 'border-neutral-300 bg-white',
              )}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full bg-white', !selected && 'hidden')} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-neutral-900">{choice.title}</span>
              <span className="mt-0.5 block text-[13px] text-pretty text-neutral-500">{choice.description}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
