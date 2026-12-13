import {cn, Label} from '@plunk/ui';
import {useId} from 'react';

import {FieldMessage} from '../FieldMessage';

import {quietLinkClassName} from './AuthLayout';
import {OneTimeCodeInput} from './OneTimeCodeInput';
import type {useOneTimeCode} from './useOneTimeCode';

/** Asks for a code from the authenticator app, or a recovery code instead. */
export function SecondFactorField({
  code,
  error,
  onEdit,
  onComplete,
  autoFocus,
}: {
  code: ReturnType<typeof useOneTimeCode>;
  error: string | null;
  onEdit: () => void;
  onComplete: (value: string) => unknown;
  autoFocus?: boolean;
}) {
  const id = useId();
  const isTotp = code.mode === 'totp';

  return (
    <div className="space-y-1.5">
      <div className="flex h-5 items-center justify-between gap-3">
        <Label htmlFor={id}>{isTotp ? 'Code from your app' : 'Recovery code'}</Label>
        <button
          type="button"
          className={cn('text-[13px]', quietLinkClassName)}
          onClick={() => {
            code.switchMode();
            onEdit();
          }}
        >
          {isTotp ? 'Use a recovery code' : 'Use your app'}
        </button>
      </div>
      <OneTimeCodeInput
        {...code.inputProps}
        id={id}
        onChange={value => {
          code.inputProps.onChange(value);
          onEdit();
        }}
        onComplete={onComplete}
        aria-invalid={error !== null}
        autoFocus={autoFocus}
      />
      <FieldMessage error={error} />
    </div>
  );
}
