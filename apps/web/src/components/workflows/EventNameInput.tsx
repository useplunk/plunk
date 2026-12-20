import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@plunk/ui';
import {Check, ChevronsUpDown} from 'lucide-react';
import {useState} from 'react';

import {useEventNames} from '../../lib/hooks/useEventNames';

/** An event name: one the project has tracked, or a new one typed into the search. */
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
  const [query, setQuery] = useState('');
  const {eventNames} = useEventNames();

  const typed = query.trim();
  const suggestions = eventNames.filter(name => name.toLowerCase().includes(typed.toLowerCase()));
  const isNew = typed !== '' && !eventNames.includes(typed);

  const choose = (name: string) => {
    onChange(name);
    setOpen(false);
  };

  return (
    // Modal, because the scroll lock of the dialog around it would stop the list from scrolling
    <Popover
      modal
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (next) setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between px-3 font-normal"
        >
          {value ? <span className="truncate">{value}</span> : <span className="text-neutral-500">{placeholder}</span>}
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
        <Command label="Events" shouldFilter={false}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="Search or type a new event name…"
            className="h-10"
          />
          <CommandList className="max-h-60">
            <CommandEmpty>No events tracked yet. Type a name to use it.</CommandEmpty>
            <CommandGroup>
              {/* First, so that Enter takes the name as typed rather than a longer one that contains it */}
              {isNew && (
                <CommandItem key="__custom__" value={`new:${typed}`} onSelect={() => choose(typed)}>
                  <span className="truncate">Use &ldquo;{typed}&rdquo;</span>
                </CommandItem>
              )}
              {suggestions.map(name => (
                <CommandItem key={name} value={name} onSelect={() => choose(name)}>
                  <span className="flex-1 truncate">{name}</span>
                  {name === value && <Check className="ml-2 h-4 w-4 shrink-0" aria-label="Selected" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
