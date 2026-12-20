import type {Template} from '@plunk/db';
import type {PaginatedResponse} from '@plunk/types';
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
          {value ? (
            <span className="truncate">{selectedName}</span>
          ) : (
            <span className="text-neutral-500">Select a template…</span>
          )}
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
        <Command label="Templates" shouldFilter={false} value={current} onValueChange={setHighlighted}>
          <CommandInput value={query} onValueChange={setQuery} placeholder="Search templates…" className="h-10" />
          <CommandList className="max-h-60">
            <CommandEmpty>{isLoading ? 'Searching…' : 'No templates found'}</CommandEmpty>
            <CommandGroup>
              {templates.map(template => (
                <CommandItem
                  key={template.id}
                  value={template.id}
                  onSelect={() => {
                    onChange(template.id);
                    setPicked(template);
                    setOpen(false);
                  }}
                >
                  <span className="flex-1 truncate">{template.name}</span>
                  <span className="ml-2 shrink-0 text-xs text-neutral-500">{template.type}</span>
                  {template.id === value && <Check className="ml-2 h-4 w-4 shrink-0" aria-label="Selected" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          {(data?.total ?? 0) > 20 && (
            <div className="border-t border-neutral-100 px-3 py-1.5 text-xs text-neutral-500">
              Showing 20 of {data!.total}. Type to narrow results.
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
