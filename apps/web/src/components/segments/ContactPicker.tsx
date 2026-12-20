import type {Contact} from '@plunk/db';
import type {ContactSchemas} from '@plunk/shared';
import type {CursorPaginatedResponse} from '@plunk/types';
import {Button, IconSpinner, Input, Label, Popover, PopoverContent, PopoverTrigger, Switch, Textarea} from '@plunk/ui';
import {Check, ChevronsUpDown, MailCheck, Search, Sparkles, X} from 'lucide-react';
import {useState} from 'react';
import useSWR from 'swr';

import {ContactStatusIcon} from '../../lib/contactStatus';
import {pluralize} from '../../lib/format';
import {useDebounced} from '../../lib/hooks/useDebounced';
import {network} from '../../lib/network';
import {inBatches, MEMBERS_PER_REQUEST, type NewMember} from '../../lib/segmentForm';
import {Segmented} from '../Segmented';

const MODES = [
  {value: 'search', label: 'Search'},
  {value: 'paste', label: 'Paste'},
] as const;

const CHIP_LIMIT = 8;

interface ContactPickerProps {
  selected: NewMember[];
  onChange: (members: NewMember[]) => void;
  /** Takes a pasted list, which can be too long to review as a selection. */
  onPaste: (members: NewMember[]) => void | Promise<void>;
  /** Emails already in the segment, which can't be picked again. */
  existing?: string[];
}

/** Picks contacts for a static segment, by searching or from a pasted list of addresses. */
export function ContactPicker({selected, onChange, onPaste, existing = []}: ContactPickerProps) {
  const [mode, setMode] = useState<'search' | 'paste'>('search');

  return (
    <div className="space-y-3">
      <Segmented label="How to add contacts" size="md" value={mode} options={MODES} onChange={setMode} />

      {mode === 'search' ? (
        <SearchContacts selected={selected} onChange={onChange} existing={existing} />
      ) : (
        <PasteEmails existing={[...existing, ...selected.map(member => member.email)]} onAdd={onPaste} />
      )}

      {selected.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {selected.slice(0, CHIP_LIMIT).map(({email}) => (
              <span
                key={email}
                className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 border border-neutral-200 pl-3 pr-1.5 py-1 text-sm text-neutral-800"
              >
                {email}
                <button
                  type="button"
                  onClick={() => onChange(selected.filter(member => member.email !== email))}
                  className="rounded-full p-0.5 hover:bg-neutral-300 transition-colors"
                  aria-label={`Remove ${email}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            {selected.length > CHIP_LIMIT && (
              <span className="inline-flex items-center rounded-full bg-neutral-100 border border-neutral-200 px-3 py-1 text-sm text-neutral-500">
                +{selected.length - CHIP_LIMIT} more
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-xs text-neutral-500 hover:text-neutral-700 transition-colors"
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}

function SearchContacts({selected, onChange, existing}: Required<Omit<ContactPickerProps, 'onPaste'>>) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const search = useDebounced(input);

  const {data, isLoading} = useSWR<CursorPaginatedResponse<Contact>>(
    open && search ? `/contacts?limit=20&search=${encodeURIComponent(search)}` : null,
    {revalidateOnFocus: false},
  );

  const isSelected = (email: string) => selected.some(member => member.email === email);
  const toggle = ({email, subscribed}: Contact) =>
    onChange(
      isSelected(email) ? selected.filter(member => member.email !== email) : [...selected, {email, subscribed}],
    );

  return (
    <Popover
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (!next) setInput('');
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-10 w-full items-center justify-between rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-500 hover:border-neutral-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 transition-colors"
        >
          <span>Search contacts…</span>
          <ChevronsUpDown className="h-4 w-4 opacity-40 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="p-0" style={{width: 'var(--radix-popover-trigger-width)'}} align="start">
        <div className="flex items-center border-b border-neutral-200 px-3 py-2">
          <Search className="mr-2 h-4 w-4 shrink-0 text-neutral-400" />
          <Input
            aria-label="Search contacts by email"
            placeholder="Type an email to search…"
            value={input}
            onChange={e => setInput(e.target.value)}
            className="border-0 p-0 h-8 focus-visible:ring-0 focus-visible:ring-offset-0 text-sm"
            autoFocus
          />
        </div>
        <div className="max-h-[240px] overflow-y-auto p-1">
          {!data?.data.length ? (
            <p className="py-6 text-center text-sm text-neutral-500">
              {!search ? 'Type to search contacts' : isLoading ? 'Searching…' : 'No contacts found'}
            </p>
          ) : (
            data.data.map(contact => {
              const isExisting = existing.includes(contact.email);
              return (
                <button
                  key={contact.id}
                  type="button"
                  disabled={isExisting}
                  onClick={() => toggle(contact)}
                  className="w-full flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-hover disabled:opacity-40 disabled:cursor-not-allowed text-left transition-colors"
                >
                  <ContactStatusIcon contact={contact} />
                  <span className="flex-1 truncate text-neutral-900">{contact.email}</span>
                  {isExisting && <span className="text-xs text-neutral-400 shrink-0">already member</span>}
                  {isSelected(contact.email) && <Check className="h-4 w-4 text-neutral-900 shrink-0" />}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function parseEmails(text: string): string[] {
  const emails = text
    .split(/[\n,;]+/)
    .map(email => email.trim().toLowerCase())
    .filter(email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
  return [...new Set(emails)];
}

/** Which of the addresses are contacts already. */
async function lookUp(emails: string[]): Promise<{found: number; created: number}> {
  const results = await Promise.all(
    inBatches(emails, MEMBERS_PER_REQUEST).map(batch =>
      network.fetch<{found: string[]; notFound: string[]}, typeof ContactSchemas.lookup>('POST', '/contacts/lookup', {
        emails: batch,
      }),
    ),
  );
  return {
    found: results.reduce((total, result) => total + result.found.length, 0),
    created: results.reduce((total, result) => total + result.notFound.length, 0),
  };
}

function PasteEmails({existing, onAdd}: {existing: string[]; onAdd: ContactPickerProps['onPaste']}) {
  const [text, setText] = useState('');
  const [subscribed, setSubscribed] = useState(true);
  const [isAdding, setIsAdding] = useState(false);

  const pasted = parseEmails(text);
  const emails = pasted.filter(email => !existing.includes(email));
  const toLookUp = useDebounced(emails.join(), 400);
  const {data: preview} = useSWR(toLookUp ? ['/contacts/lookup', toLookUp] : null, () => lookUp(toLookUp.split(',')), {
    revalidateOnFocus: false,
  });

  const handleAdd = async () => {
    setIsAdding(true);
    await onAdd(emails.map(email => ({email, subscribed})));
    setIsAdding(false);
    setText('');
  };

  return (
    <div className="space-y-3">
      <Textarea
        aria-label="Email addresses"
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder={
          'Paste emails here, one per line or comma-separated…\n\nalice@example.com\nbob@example.com, carol@example.com'
        }
        rows={6}
        className="resize-none font-mono"
      />

      {text.trim() === '' ? (
        <p className="text-xs text-neutral-500">Accepts newline, comma, or semicolon-separated addresses</p>
      ) : emails.length === 0 ? (
        <p className="text-xs text-neutral-500">
          {pasted.length > 0 ? 'All detected emails are already added' : 'No valid emails detected'}
        </p>
      ) : !preview ? (
        <div className="flex items-center gap-1.5 text-xs text-neutral-500">
          <IconSpinner size="sm" className="h-3 w-3" /> Checking…
        </div>
      ) : (
        <div className="rounded-md border border-neutral-200 divide-y divide-neutral-100 text-sm overflow-hidden">
          {preview.found > 0 && (
            <div className="flex items-center gap-2 px-3 py-2.5 text-neutral-700">
              <MailCheck className="h-4 w-4 text-green-600 shrink-0" />
              {pluralize(preview.found, 'existing contact')}
            </div>
          )}
          {preview.created > 0 && (
            <div className="flex items-center justify-between px-3 py-2.5">
              <div className="flex items-center gap-2 text-neutral-700">
                <Sparkles className="h-4 w-4 text-amber-500 shrink-0" />
                {preview.created} new — will be created
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Label htmlFor="subscribe-new" className="text-xs text-neutral-500 cursor-pointer">
                  Subscribe
                </Label>
                <Switch id="subscribe-new" checked={subscribed} onCheckedChange={setSubscribed} />
              </div>
            </div>
          )}
        </div>
      )}

      <Button
        type="button"
        onClick={() => void handleAdd()}
        disabled={emails.length === 0 || isAdding}
        className="w-full"
      >
        Add {emails.length > 0 ? pluralize(emails.length, 'contact') : 'contacts'}
      </Button>
    </div>
  );
}
