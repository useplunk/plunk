import type {Template} from '@plunk/db';
import type {PaginatedResponse} from '@plunk/types';
import {Combobox, ComboboxContent, ComboboxItem, ComboboxTrigger} from '@plunk/ui';
import {useState} from 'react';
import useSWR from 'swr';

import {useDebounced} from '../lib/hooks/useDebounced';

interface TemplateSearchPickerProps {
  id: string;
  value: string;
  /** Display name for the pre-selected template (avoids a fetch just to show the name) */
  initialName?: string;
  onChange: (id: string) => void;
}

/**
 * Combobox for picking a template.
 * Fires a debounced server-side search (/templates?search=…&pageSize=20)
 * so it works correctly regardless of how many templates exist.
 */
export function TemplateSearchPicker({id, value, initialName, onChange}: TemplateSearchPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState('');
  const [picked, setPicked] = useState<Template | null>(null);
  const search = useDebounced(query.trim());

  const {data, isLoading} = useSWR<PaginatedResponse<Template>>(
    open ? `/templates?pageSize=20${search ? `&search=${encodeURIComponent(search)}` : ''}` : null,
    {keepPreviousData: true, revalidateOnFocus: false},
  );

  const templates = data?.data ?? [];
  // Command loses its highlight when a search replaces the options, and Enter would then do nothing
  const current = templates.some(template => template.id === highlighted) ? highlighted : (templates[0]?.id ?? '');

  const selectedName = picked?.id === value ? picked.name : initialName;

  return (
    <Combobox
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (next) {
          setQuery('');
          setHighlighted(value);
        }
      }}
    >
      <ComboboxTrigger id={id}>
        {value ? (
          <span className="truncate">{selectedName}</span>
        ) : (
          <span className="text-neutral-500">Select a template…</span>
        )}
      </ComboboxTrigger>
      <ComboboxContent
        label="Templates"
        searchPlaceholder="Search templates…"
        search={query}
        onSearchChange={setQuery}
        empty={isLoading ? 'Searching…' : 'No templates found'}
        footer={(data?.total ?? 0) > 20 && `Showing 20 of ${data!.total}. Type to narrow results.`}
        shouldFilter={false}
        value={current}
        onValueChange={setHighlighted}
      >
        {templates.map(template => (
          <ComboboxItem
            key={template.id}
            value={template.id}
            checked={template.id === value}
            onSelect={() => {
              onChange(template.id);
              setPicked(template);
              setOpen(false);
            }}
          >
            <span className="flex-1 truncate">{template.name}</span>
            <span className="ml-2 shrink-0 text-xs text-neutral-500">{template.type}</span>
          </ComboboxItem>
        ))}
      </ComboboxContent>
    </Combobox>
  );
}
