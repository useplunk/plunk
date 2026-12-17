import {cn} from '@plunk/ui';
import type {ComponentProps} from 'react';
import React, {useState} from 'react';

export type OneTimeCodeMode = 'totp' | 'recovery';

const MODES = {
  // Authenticator apps show "123 456", so the slots group the same way.
  totp: {length: 6, groups: [3, 3], allowed: /[^0-9]/g, inputMode: 'numeric', autoComplete: 'one-time-code'},
  // Recovery codes are shown as xxxxx-xxxxx; the dash is display only and never part of the value.
  recovery: {length: 10, groups: [5, 5], allowed: /[^a-z0-9]/g, inputMode: 'text', autoComplete: 'off'},
} as const;

/** The value's length once it is complete, for callers that enable a submit button. */
export function oneTimeCodeLength(mode: OneTimeCodeMode) {
  return MODES[mode].length;
}

interface OneTimeCodeInputProps extends Omit<
  ComponentProps<'input'>,
  'value' | 'onChange' | 'type' | 'maxLength' | 'inputMode' | 'size'
> {
  mode: OneTimeCodeMode;
  value: string;
  onChange: (value: string) => void;
  /** Called when the last character is typed or pasted, so the form can submit itself. */
  onComplete?: (value: string) => void;
}

/**
 * A second-factor code drawn as one box per character, grouped like the code is shown to the
 * user. Underneath is a single native input stretched over the boxes, so pasting a whole code
 * ("123 456", "ABCDE-FGHIJ"), SMS/password-manager autofill, and mobile number pads all work as
 * they do in a plain field. The caret is pinned to the end: the code is typed or pasted in order.
 */
export function OneTimeCodeInput({
  mode,
  value,
  onChange,
  onComplete,
  className,
  disabled,
  onFocus,
  onBlur,
  ...props
}: OneTimeCodeInputProps) {
  const {length, groups, allowed, inputMode, autoComplete} = MODES[mode];
  const [focused, setFocused] = useState(false);
  const invalid = props['aria-invalid'] === true || props['aria-invalid'] === 'true';
  const activeIndex = Math.min(value.length, length - 1);

  const slotGroups = groups.map((size, groupIndex) => {
    const start = groups.slice(0, groupIndex).reduce((sum, n) => sum + n, 0);
    return Array.from({length: size}, (_, i) => start + i);
  });

  const boxClass = (hasValue: boolean, active: boolean) =>
    cn(
      'rounded-lg border bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[border-color,box-shadow] duration-150',
      invalid ? 'border-red-500' : hasValue ? 'border-neutral-300' : 'border-neutral-200',
      // The kit's input focus ring, so a code box looks focused the same way as the fields beside it.
      active && cn('ring-2 ring-offset-2', invalid ? 'ring-red-500/40' : 'ring-ring'),
    );

  const caret = <span className="h-5 w-px animate-[otp-caret_1s_step-end_infinite] bg-neutral-900" />;
  const separator = <span className="h-px w-3 self-center bg-neutral-300" />;

  return (
    <div className={cn('relative w-full', disabled && 'opacity-60', className)}>
      {/* Both modes share one grid: six square columns around a separator, filling the width so the
          row lines up with the fields and buttons around it. The row height is always one square,
          so switching between an app code and a recovery code doesn't move anything. */}
      <div
        aria-hidden
        className="grid w-full grid-cols-[repeat(3,minmax(0,1fr))_auto_repeat(3,minmax(0,1fr))] gap-2 text-neutral-900"
      >
        {mode === 'totp' ? (
          slotGroups.map((slots, groupIndex) => (
            <React.Fragment key={groupIndex}>
              {groupIndex > 0 && separator}
              {slots.map(index => {
                const char = value[index];
                const active = focused && !disabled && index === activeIndex;
                return (
                  <div
                    key={index}
                    className={cn(
                      'flex aspect-square items-center justify-center text-xl font-medium tabular-nums',
                      boxClass(!!char, active),
                    )}
                  >
                    {char ?? (active && caret)}
                  </div>
                );
              })}
            </React.Fragment>
          ))
        ) : (
          <>
            {/* Sizes the row to one square, as in app-code mode; the code boxes lie over it. */}
            <span className="invisible col-start-1 row-start-1 aspect-square" />
            {slotGroups.map((slots, groupIndex) => {
              const active =
                focused && !disabled && activeIndex >= (slots[0] ?? 0) && activeIndex <= (slots.at(-1) ?? 0);
              return (
                <React.Fragment key={groupIndex}>
                  {groupIndex > 0 && <span className="col-start-4 row-start-1 flex">{separator}</span>}
                  {/* Recovery codes are printed as two blocks of five, so each block is one box. */}
                  <div
                    className={cn(
                      'row-start-1 flex items-center px-1.5',
                      groupIndex === 0 ? 'col-span-3 col-start-1' : 'col-span-3 col-start-5',
                      boxClass(
                        slots.some(index => value[index]),
                        active,
                      ),
                    )}
                  >
                    {slots.map(index => {
                      const char = value[index];
                      return (
                        <span
                          key={index}
                          className="flex flex-1 items-center justify-center font-mono text-base font-medium"
                        >
                          {char ??
                            (focused && !disabled && index === activeIndex ? (
                              caret
                            ) : (
                              <span className="h-1 w-1 rounded-full bg-neutral-300" />
                            ))}
                        </span>
                      );
                    })}
                  </div>
                </React.Fragment>
              );
            })}
          </>
        )}
      </div>

      <input
        {...props}
        type="text"
        value={value}
        disabled={disabled}
        inputMode={inputMode}
        autoComplete={autoComplete}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        // No maxLength: it would cut a pasted "123 456" or "abcde-fghij" before the spaces and
        // dashes are stripped. onChange trims to length instead.
        // Transparent text and caret: the boxes above draw both.
        className="absolute inset-0 h-full w-full cursor-text appearance-none border-0 bg-transparent p-0 shadow-none focus:shadow-none focus:ring-0 focus:outline-none focus-visible:outline-none text-transparent caret-transparent outline-none selection:bg-transparent disabled:cursor-not-allowed"
        onChange={event => {
          const next = event.target.value.toLowerCase().replace(allowed, '').slice(0, length);
          onChange(next);
          if (next.length === length && value.length !== length) onComplete?.(next);
        }}
        onSelect={event => {
          const input = event.currentTarget;
          const end = input.value.length;
          if (input.selectionStart !== end || input.selectionEnd !== end) input.setSelectionRange(end, end);
        }}
        onFocus={event => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={event => {
          setFocused(false);
          onBlur?.(event);
        }}
      />
    </div>
  );
}
