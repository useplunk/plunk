import {cn} from '@plunk/ui';

/**
 * The line under an input: its error, else its hint. Forms put every error here, under the field
 * it concerns (a server error under the last field), and the line keeps its height when empty, so
 * an error never pushes the form around.
 */
export function FieldMessage({error, hint, className}: {error?: string | null; hint?: string; className?: string}) {
  return (
    <p
      role={error ? 'alert' : undefined}
      className={cn('min-h-[18px] text-[13px] leading-[18px]', error ? 'text-red-600' : 'text-neutral-500', className)}
    >
      {error ?? hint}
    </p>
  );
}

/** Turns an input red while its aria-invalid is true, to go with the error under it. */
export const invalidFieldClass = 'aria-[invalid=true]:border-red-500 aria-[invalid=true]:focus-visible:ring-red-500/40';
