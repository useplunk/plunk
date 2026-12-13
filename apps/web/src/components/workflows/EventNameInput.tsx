import {Command, CommandGroup, CommandItem, CommandList, Input} from '@plunk/ui';
import {useState} from 'react';

import {useEventNames} from '../../lib/hooks/useEventNames';

/** A free-text event name, with the events the project has tracked offered as suggestions. */
export function EventNameInput({
  id,
  value,
  onChange,
  placeholder = 'e.g., user.signup, email.open',
}: {
  id: string;
  value: string;
  onChange: (eventName: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const {eventNames} = useEventNames();

  const typed = value.trim();
  const suggestions = eventNames.filter(name => name.toLowerCase().includes(value.toLowerCase()));
  const isNew = typed !== '' && !eventNames.includes(typed);

  const choose = (name: string) => {
    onChange(name);
    setOpen(false);
  };

  return (
    <div className="relative">
      <Input
        id={id}
        type="text"
        value={value}
        onChange={e => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        // Delay closing so CommandItem's onSelect has time to fire
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        required
        autoComplete="off"
      />
      {open && (suggestions.length > 0 || isNew) && (
        <div className="absolute z-50 w-full mt-1 rounded-md border border-neutral-200 bg-white shadow-md">
          <Command>
            <CommandList>
              <CommandGroup>
                {suggestions.map(name => (
                  <CommandItem key={name} value={name} onSelect={() => choose(name)}>
                    {name}
                  </CommandItem>
                ))}
                {isNew && (
                  <CommandItem key="__custom__" value={typed} onSelect={() => choose(typed)}>
                    Use &ldquo;{typed}&rdquo;
                  </CommandItem>
                )}
              </CommandGroup>
            </CommandList>
          </Command>
        </div>
      )}
    </div>
  );
}
