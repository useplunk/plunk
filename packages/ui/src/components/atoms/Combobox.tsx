import * as PopoverPrimitive from '@radix-ui/react-popover';
import {Command as CommandPrimitive} from 'cmdk';
import {Check, ChevronDown, Search} from 'lucide-react';
import * as React from 'react';

import {cn} from '../../lib';

import {CommandEmpty, CommandGroup} from './Command';
import {PopoverContent} from './Popover';
import {selectItemClass, selectTriggerClass} from './Select';

/**
 * A `Select` with a search field, for lists too long to scan. Closed and open it looks like `Select`: use this
 * for any form field that picks from a searchable list, not a `Button` with a `Popover`.
 *
 * Modal like `Select`, which also lets the list scroll inside a dialog.
 */
function Combobox(props: Omit<React.ComponentProps<typeof PopoverPrimitive.Root>, 'modal'>) {
  return <PopoverPrimitive.Root modal {...props} />;
}

/** `children` is what is chosen, or the placeholder. */
function ComboboxTrigger({
  className,
  children,
  onKeyDown,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return (
    <PopoverPrimitive.Trigger
      type="button"
      role="combobox"
      className={cn(selectTriggerClass, 'gap-2', className)}
      onKeyDown={event => {
        onKeyDown?.(event);
        // The arrow keys open a Select too
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          event.currentTarget.click();
        }
      }}
      {...props}
    >
      <span className="flex min-w-0 flex-1 text-left">{children}</span>
      <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
    </PopoverPrimitive.Trigger>
  );
}

interface ComboboxContentProps extends React.ComponentProps<typeof CommandPrimitive> {
  /** Names the list for screen readers. */
  label: string;
  searchPlaceholder: string;
  /** Set both to search yourself, together with `shouldFilter={false}`. */
  search?: string;
  onSearchChange?: (search: string) => void;
  /** Shown when nothing matches. */
  empty: React.ReactNode;
  /** A line under the list. */
  footer?: React.ReactNode;
}

/** `className` is for the panel, which is as wide as the trigger. The other props go to `Command`. */
function ComboboxContent({
  className,
  searchPlaceholder,
  search,
  onSearchChange,
  empty,
  footer,
  children,
  ...props
}: ComboboxContentProps) {
  return (
    <PopoverContent
      align="start"
      sideOffset={8}
      collisionPadding={16}
      className={cn('w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] overflow-hidden p-0', className)}
    >
      <CommandPrimitive {...props}>
        <div className="flex items-center border-b border-neutral-200 px-3">
          <Search className="mr-2 h-4 w-4 shrink-0 text-neutral-400" />
          <CommandPrimitive.Input
            value={search}
            onValueChange={onSearchChange}
            placeholder={searchPlaceholder}
            className="h-9 w-full border-0 bg-transparent p-0 text-sm outline-none! ring-0! placeholder:text-neutral-500"
          />
        </div>
        {/* With the search row, as tall as a Select's list */}
        <CommandPrimitive.List className="max-h-[min(21.75rem,calc(var(--radix-popover-content-available-height)-5rem))] overflow-y-auto overflow-x-hidden p-1">
          <CommandEmpty>{empty}</CommandEmpty>
          {children}
        </CommandPrimitive.List>
        {footer && <div className="border-t border-neutral-100 px-3 py-1.5 text-xs text-neutral-500">{footer}</div>}
      </CommandPrimitive>
    </PopoverContent>
  );
}

function ComboboxGroup({className, ...props}: React.ComponentProps<typeof CommandGroup>) {
  return (
    <CommandGroup
      className={cn(
        'p-0 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:normal-case [&_[cmdk-group-heading]]:tracking-normal [&_[cmdk-group-heading]]:text-neutral-500',
        className,
      )}
      {...props}
    />
  );
}

interface ComboboxItemProps extends React.ComponentProps<typeof CommandPrimitive.Item> {
  /** Whether this is what is chosen. Not the highlighted row, which follows the pointer and arrow keys. */
  checked?: boolean;
}

function ComboboxItem({className, checked = false, children, ...props}: ComboboxItemProps) {
  return (
    <CommandPrimitive.Item
      className={cn(
        selectItemClass,
        'aria-selected:bg-neutral-100 aria-selected:text-neutral-900 data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50',
        className,
      )}
      {...props}
    >
      {checked && <Check className="absolute left-2 h-4 w-4" aria-label="Selected" />}
      {children}
    </CommandPrimitive.Item>
  );
}

export {Combobox, ComboboxTrigger, ComboboxContent, ComboboxGroup, ComboboxItem};
