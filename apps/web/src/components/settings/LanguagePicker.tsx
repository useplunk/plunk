import {type Language, SUPPORTED_LANGUAGES} from '@plunk/shared';
import {Combobox, ComboboxContent, ComboboxItem, ComboboxTrigger} from '@plunk/ui';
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
    <Combobox open={open} onOpenChange={setOpen}>
      <ComboboxTrigger id={id}>
        {selected ? <LanguageName language={selected} /> : <span className="text-neutral-500">Select a language…</span>}
      </ComboboxTrigger>
      <ComboboxContent
        label="Languages"
        searchPlaceholder="Search languages…"
        empty="No languages found"
        // 26rem fits the longest language, also where the field itself is narrower
        className="w-[max(var(--radix-popover-trigger-width),26rem)]"
        defaultValue={value}
        // Command's own filter is fuzzy: it also matches letters scattered through a name
        filter={(_code, search, keywords) =>
          keywords?.some(keyword => fold(keyword).includes(fold(search.trim()))) ? 1 : 0
        }
      >
        {LANGUAGES.map(language => (
          <ComboboxItem
            key={language.code}
            value={language.code}
            keywords={[language.name, language.nativeName, language.code]}
            checked={language.code === value}
            onSelect={() => {
              onChange(language.code);
              setOpen(false);
            }}
          >
            <LanguageName language={language} />
          </ComboboxItem>
        ))}
      </ComboboxContent>
    </Combobox>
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
