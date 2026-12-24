import {type Language, SUPPORTED_LANGUAGES} from '@plunk/shared';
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

import {LanguageFlag} from './LanguageFlag';

const LANGUAGES = [...SUPPORTED_LANGUAGES].sort((a, b) => a.name.localeCompare(b.name, 'en'));

/** Lowercase without accents, so "cestina" finds Čeština. */
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Combobox for picking a language, by its English name, its own name or its code. */
export function LanguagePicker({id, value, onChange}: {id: string; value: string; onChange: (code: string) => void}) {
  const [open, setOpen] = useState(false);
  const selected = LANGUAGES.find(language => language.code === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between px-3 font-normal"
        >
          {selected ? <LanguageName language={selected} /> : <span className="text-neutral-500">Select a language…</span>}
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      {/* 26rem fits the longest language, also where the field itself is narrower */}
      <PopoverContent
        align="start"
        collisionPadding={16}
        className="w-[max(var(--radix-popover-trigger-width),26rem)] max-w-[calc(100vw-2rem)] p-0"
      >
        <Command
          label="Languages"
          defaultValue={value}
          // Command's own filter is fuzzy: it also matches letters scattered through a name
          filter={(_code, search, keywords) =>
            keywords?.some(keyword => fold(keyword).includes(fold(search.trim()))) ? 1 : 0
          }
        >
          <CommandInput placeholder="Search languages…" className="h-10" />
          <CommandList className="max-h-60">
            <CommandEmpty>No languages found</CommandEmpty>
            <CommandGroup>
              {LANGUAGES.map(language => (
                <CommandItem
                  key={language.code}
                  value={language.code}
                  keywords={[language.name, language.nativeName, language.code]}
                  onSelect={() => {
                    onChange(language.code);
                    setOpen(false);
                  }}
                >
                  <LanguageName language={language} />
                  {language.code === value && <Check className="ml-auto h-4 w-4 shrink-0" aria-label="Selected" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function LanguageName({language}: {language: Language}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <LanguageFlag flag={language.flag} />
      {/* Only the native name gives way, until this one alone is wider than the space beside the flag */}
      <span className="max-w-[calc(100%-1.8rem)] shrink-0 truncate">{language.name}</span>
      {language.nativeName !== language.name && (
        <span lang={language.code} className="truncate text-xs text-neutral-500">
          {language.nativeName}
        </span>
      )}
    </span>
  );
}
