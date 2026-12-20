import type {Template} from '@plunk/db';
import type {PaginatedResponse} from '@plunk/types';
import {Command, CommandGroup, CommandItem, CommandList, Input} from '@plunk/ui';
import {ChevronDown} from 'lucide-react';
import {useRef, useState} from 'react';
import useSWR from 'swr';

import {useDebounced} from '../lib/hooks/useDebounced';

interface TemplateSearchPickerProps {
  value: string;
  /** Display name for the pre-selected template (avoids a fetch just to show the name) */
  initialName?: string;
  onChange: (id: string) => void;
}

/**
 * Inline combobox for picking a template.
 * Fires a debounced server-side search (/templates?search=…&pageSize=20)
 * so it works correctly regardless of how many templates exist.
 */
export function TemplateSearchPicker({value, initialName, onChange}: TemplateSearchPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(initialName ?? '');
  const [picked, setPicked] = useState<Template | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const search = useDebounced(query);

  const {data, isLoading} = useSWR<PaginatedResponse<Template>>(
    open ? `/templates?pageSize=20${search ? `&search=${encodeURIComponent(search)}` : ''}` : null,
    {revalidateOnFocus: false},
  );

  const selectedName = (picked?.id === value ? picked.name : initialName) ?? '';

  return (
    <div className="relative">
      <Input
        ref={inputRef}
        type="text"
        value={open ? query : value ? selectedName : ''}
        onChange={e => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          setQuery(selectedName);
          setOpen(true);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search templates…"
        autoComplete="off"
        className="pr-8"
      />
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />

      {open && (
        // Pressing inside the list must not blur the input, or the blur timer can unmount the option before its click
        <div
          onMouseDown={e => e.preventDefault()}
          className="absolute z-50 w-full mt-1 rounded-md border border-neutral-200 bg-white shadow-md max-h-60 overflow-y-auto"
        >
          {isLoading ? (
            <div className="px-3 py-2 text-sm text-neutral-500">Searching…</div>
          ) : !data?.data.length ? (
            <div className="px-3 py-2 text-sm text-neutral-500">No templates found</div>
          ) : (
            <Command>
              <CommandList>
                <CommandGroup>
                  {data.data.map(t => (
                    <CommandItem
                      key={t.id}
                      value={t.id}
                      onSelect={() => {
                        onChange(t.id);
                        setPicked(t);
                        setOpen(false);
                        // Release focus so that clicking the input again reopens the list
                        inputRef.current?.blur();
                      }}
                    >
                      <span className="flex-1 truncate">{t.name}</span>
                      <span className="ml-2 text-xs text-neutral-400 shrink-0">{t.type}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          )}
          {(data?.total ?? 0) > 20 && (
            <div className="px-3 py-1.5 text-xs text-neutral-400 border-t border-neutral-100">
              Showing 20 of {data!.total} — type to narrow results
            </div>
          )}
        </div>
      )}
    </div>
  );
}
