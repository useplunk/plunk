import type {Campaign, Contact, Template, Workflow} from '@plunk/db';
import type {CursorPaginatedResponse, PaginatedResponse} from '@plunk/types';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  Kbd,
  setThemePreference,
  THEME_OPTIONS,
  useThemePreference,
} from '@plunk/ui';
import {
  BookOpen,
  Check,
  Clock,
  Copy,
  FileText,
  FolderOpen,
  KeyRound,
  Layers,
  type LucideIcon,
  Megaphone,
  Users,
  Workflow as WorkflowIcon,
} from 'lucide-react';
import {useRouter} from 'next/router';
import {createContext, Fragment, type ReactNode, useContext, useEffect, useMemo, useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {WIKI_URI} from '../lib/constants';
import {useActiveProject} from '../lib/contexts/ActiveProjectProvider';
import {useCopy} from '../lib/hooks/useCopy';
import {useDebounced} from '../lib/hooks/useDebounced';
import {useSegments} from '../lib/hooks/useSegments';
import {CREATE_ACTIONS, type Destination, PAGES} from '../lib/navigation';
import {addRecentPage, getRecentPages} from '../lib/recentPages';

/** How long after the first key of a shortcut the second still counts. */
const CHORD_MS = 1500;

const DESTINATIONS = [...PAGES, ...CREATE_ACTIONS];

interface Item {
  /** Unique in the palette. cmdk hides an item whose value doesn't match the search, and ranks the rest by it. */
  value: string;
  icon: LucideIcon;
  label: string;
  trailing?: ReactNode;
  onSelect: () => void;
}

interface Group {
  heading: string;
  items: Item[];
}

const OpenPaletteContext = createContext<() => void>(() => {});

/** Opens the command palette, as ⌘K does. */
export const useOpenCommandPalette = () => useContext(OpenPaletteContext);

/** ⌘K, and the two-key shortcuts, for every page inside it. */
export function CommandPaletteProvider({children}: {children: ReactNode}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let firstKey: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(prev => !prev);
        return;
      }

      if (open || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;

      const key = e.key.toLowerCase();
      const started = firstKey;
      firstKey = null;
      clearTimeout(timer);

      if (started) {
        const destination = DESTINATIONS.find(
          ({shortcut}) => shortcut[0].toLowerCase() === started && shortcut[1].toLowerCase() === key,
        );
        if (!destination) return;
        e.preventDefault();
        addRecentPage({label: destination.name, href: destination.href});
        void router.push(destination.href);
      } else if (DESTINATIONS.some(({shortcut}) => shortcut[0].toLowerCase() === key)) {
        e.preventDefault();
        firstKey = key;
        timer = setTimeout(() => {
          firstKey = null;
        }, CHORD_MS);
      }
    };

    document.addEventListener('keydown', handleKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [router, open]);

  const openPalette = useMemo(() => () => setOpen(true), []);

  return (
    <OpenPaletteContext.Provider value={openPalette}>
      <CommandDialog open={open} onOpenChange={setOpen}>
        {/* Mounted per opening, so each one starts with an empty search */}
        <Palette close={() => setOpen(false)} />
      </CommandDialog>
      {children}
    </OpenPaletteContext.Provider>
  );
}

function matches(text: string, query: string): boolean {
  return text.toLowerCase().includes(query.toLowerCase());
}

function Palette({close}: {close: () => void}) {
  const router = useRouter();
  const {activeProject, availableProjects, setActiveProject} = useActiveProject();
  const {copy} = useCopy();
  const theme = useThemePreference();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounced(query);
  const [recentPages] = useState(getRecentPages);
  const isSearching = debouncedQuery.length > 0;

  const search = encodeURIComponent(debouncedQuery);
  const once = {revalidateOnFocus: false};
  const {data: contacts} = useSWR<CursorPaginatedResponse<Contact>>(
    isSearching ? `/contacts?search=${search}&limit=5` : null,
    once,
  );
  const {data: templates} = useSWR<PaginatedResponse<Template>>(
    isSearching ? `/templates?search=${search}&pageSize=5` : null,
    once,
  );
  const {data: workflows} = useSWR<PaginatedResponse<Workflow>>(
    isSearching ? `/workflows?search=${search}&pageSize=5` : null,
    once,
  );
  const {data: campaigns} = useSWR<PaginatedResponse<Campaign>>(isSearching ? '/campaigns?pageSize=20' : null, once);
  const {data: segments = []} = useSegments({enabled: isSearching});

  const navigate = (href: string, label: string) => {
    void router.push(href);
    addRecentPage({label, href});
    close();
  };

  const toItem = (destination: Destination): Item => ({
    value: `go-${destination.name}-${destination.keywords}`,
    icon: destination.icon,
    label: destination.name,
    trailing: (
      <span className="ml-auto flex items-center gap-0.5 shrink-0">
        {destination.shortcut.map(key => (
          <Kbd key={key}>{key}</Kbd>
        ))}
      </span>
    ),
    onSelect: () => navigate(destination.href, destination.name),
  });

  const found = (
    heading: string,
    icon: LucideIcon,
    href: string,
    rows: {id: string; label: string; alsoFoundBy?: string}[] | undefined,
  ): Group => ({
    heading,
    items: (rows ?? []).map(({id, label, alsoFoundBy = ''}) => ({
      value: `${href}/${id}-${label} ${alsoFoundBy}`,
      icon,
      label,
      onSelect: () => navigate(`${href}/${id}`, label),
    })),
  });

  const byName = ({id, name}: {id: string; name: string}) => ({id, label: name});

  // The static entries answer at once, so they follow the typing rather than the debounced search.
  const isFound = (text: string) => !isSearching || matches(text, query);

  const publicKey = activeProject?.public;
  const developer: (Item & {keywords: string})[] = [
    {
      keywords: 'manage api keys secret create roll revoke developer',
      value: 'manage-api-keys-secret-create-roll-revoke-developer',
      icon: KeyRound,
      label: 'Manage API keys',
      onSelect: () => navigate('/settings?tab=general#api-keys', 'API keys'),
    },
    ...(publicKey
      ? [
          {
            keywords: 'copy public key frontend client developer',
            value: 'copy-public-key-frontend-client-developer',
            icon: Copy,
            label: 'Copy public key',
            trailing: (
              <span className="ml-auto font-mono text-xs text-neutral-400 truncate max-w-[120px]">
                {publicKey.slice(0, 8)}…
              </span>
            ),
            onSelect: () => {
              void copy(publicKey).then(ok => ok && toast.success('Public key copied'));
              close();
            },
          },
        ]
      : []),
    {
      keywords: 'documentation docs wiki help',
      value: 'open-documentation-docs-wiki-help',
      icon: BookOpen,
      label: 'Documentation',
      onSelect: () => {
        window.open(WIKI_URI, '_blank', 'noopener,noreferrer');
        close();
      },
    },
  ];

  const groups: Group[] = [
    ...(isSearching
      ? [
          found(
            'Contacts',
            Users,
            '/contacts',
            contacts?.data.map(({id, email}) => ({id, label: email})),
          ),
          found(
            'Campaigns',
            Megaphone,
            '/campaigns',
            campaigns?.data
              .filter(c => matches(c.name, debouncedQuery) || matches(c.subject, debouncedQuery))
              .map(({id, name, subject}) => ({id, label: name, alsoFoundBy: subject})),
          ),
          found('Templates', FileText, '/templates', templates?.data.map(byName)),
          found('Workflows', WorkflowIcon, '/workflows', workflows?.data.map(byName)),
          found('Segments', Layers, '/segments', segments.filter(s => matches(s.name, debouncedQuery)).map(byName)),
        ]
      : [
          {
            heading: 'Recent',
            items: recentPages.map(page => ({
              value: `recent-${page.href}`,
              icon: Clock,
              label: page.label,
              onSelect: () => navigate(page.href, page.label),
            })),
          },
        ]),
    {
      heading: 'Switch project',
      items:
        availableProjects.length < 2
          ? []
          : availableProjects
              .filter(project => isFound(project.name))
              .map(project => ({
                value: `project-${project.id}-${project.name}`,
                icon: FolderOpen,
                label: project.name,
                trailing: project.id === activeProject?.id && (
                  <Check className="ml-auto h-4 w-4 text-neutral-400 shrink-0" />
                ),
                onSelect: () => {
                  setActiveProject(project);
                  close();
                },
              })),
    },
    {heading: 'Go to', items: PAGES.filter(page => isFound(`${page.name} ${page.keywords}`)).map(toItem)},
    {heading: 'Create', items: CREATE_ACTIONS.filter(a => isFound(`${a.name} ${a.keywords}`)).map(toItem)},
    {heading: 'Developer', items: developer.filter(item => isFound(item.keywords))},
    {
      heading: 'Theme',
      items: THEME_OPTIONS.filter(({label}) => isFound(`${label} theme ${label} mode appearance`)).map(
        ({value, label, icon}) => ({
          value: `${value} theme ${value} mode appearance`,
          icon,
          label,
          trailing: theme === value && <Check className="ml-auto h-4 w-4 text-neutral-400 shrink-0" />,
          onSelect: () => {
            setThemePreference(value);
            close();
          },
        }),
      ),
    },
  ].filter(group => group.items.length > 0);

  return (
    <>
      <CommandInput placeholder="Search or jump to…" value={query} onValueChange={setQuery} />
      <CommandList className="pb-2">
        <CommandEmpty>No results for &ldquo;{query}&rdquo;</CommandEmpty>

        {groups.map((group, index) => (
          <Fragment key={group.heading}>
            {index > 0 && <CommandSeparator />}
            <CommandGroup heading={group.heading}>
              {group.items.map(({value, icon: Icon, label, trailing, onSelect}) => (
                <CommandItem key={value} value={value} onSelect={onSelect}>
                  <Icon className="mr-3 h-4 w-4 text-neutral-400 shrink-0" />
                  <span>{label}</span>
                  {trailing}
                </CommandItem>
              ))}
            </CommandGroup>
          </Fragment>
        ))}
      </CommandList>

      <div className="flex items-center justify-between border-t border-neutral-100 px-4 py-2.5">
        <span className="text-xs text-neutral-400">
          <Kbd>G</Kbd> go to · <Kbd>N</Kbd> new
        </span>
        <span className="flex items-center gap-3 text-xs text-neutral-400">
          <span className="flex items-center gap-1">
            <Kbd>↑↓</Kbd> navigate
          </span>
          <span className="flex items-center gap-1">
            <Kbd>↵</Kbd> open
          </span>
          <span className="flex items-center gap-1">
            <Kbd>esc</Kbd> close
          </span>
        </span>
      </div>
    </>
  );
}
