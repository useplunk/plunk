'use client';

import {Monitor, Moon, Sun} from 'lucide-react';
import * as React from 'react';

import {cn} from '../../lib';
import {setThemePreference, type ThemePreference, useThemePreference} from '../../lib/theme';

export const THEME_OPTIONS = [
  {value: 'system', label: 'System', icon: Monitor},
  {value: 'light', label: 'Light', icon: Sun},
  {value: 'dark', label: 'Dark', icon: Moon},
] as const satisfies readonly {value: ThemePreference; label: string; icon: React.ElementType}[];

/** System, light or dark. Native radios, so the arrow keys work and it counts as one tab stop. */
export function ThemeSwitch({className}: {className?: string}) {
  const preference = useThemePreference();
  const name = React.useId();

  return (
    <fieldset
      className={cn('inline-flex items-center gap-0.5 rounded-full border border-neutral-200 p-0.5', className)}
      // Inside a menu, arrow keys belong to the radios and not to the menu.
      onKeyDown={event => event.key.startsWith('Arrow') && event.stopPropagation()}
    >
      <legend className="sr-only">Theme</legend>
      {THEME_OPTIONS.map(({value, label, icon: Icon}) => (
        <label
          key={value}
          title={label}
          className="relative flex h-6 w-7 cursor-pointer items-center justify-center rounded-full text-neutral-500 transition-colors hover:text-neutral-900 has-checked:bg-neutral-100 has-checked:text-neutral-900 has-focus-visible:ring-2 has-focus-visible:ring-ring"
        >
          <input
            type="radio"
            name={name}
            value={value}
            checked={preference === value}
            onChange={() => setThemePreference(value)}
            className="sr-only"
          />
          <Icon className="h-3.5 w-3.5" aria-hidden />
          <span className="sr-only">{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
