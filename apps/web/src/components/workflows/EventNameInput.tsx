import {Combobox, ComboboxContent, ComboboxItem, ComboboxTrigger} from '@plunk/ui';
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
    <Combobox
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (next) setQuery('');
      }}
    >
      <ComboboxTrigger id={id}>
        {value ? <span className="truncate">{value}</span> : <span className="text-neutral-500">{placeholder}</span>}
      </ComboboxTrigger>
      <ComboboxContent
        label="Events"
        searchPlaceholder="Search or type a new event name…"
        search={query}
        onSearchChange={setQuery}
        empty="No events tracked yet. Type a name to use it."
        shouldFilter={false}
        defaultValue={value}
      >
        {/* First, so that Enter takes the name as typed rather than a longer one that contains it */}
        {isNew && (
          <ComboboxItem key="__custom__" value={`new:${typed}`} onSelect={() => choose(typed)}>
            <span className="truncate">Use &ldquo;{typed}&rdquo;</span>
          </ComboboxItem>
        )}
        {suggestions.map(name => (
          <ComboboxItem key={name} value={name} checked={name === value} onSelect={() => choose(name)}>
            <span className="truncate">{name}</span>
          </ComboboxItem>
        ))}
      </ComboboxContent>
    </Combobox>
  );
}
