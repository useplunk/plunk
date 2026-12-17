import {
  Activity,
  BarChart3,
  FileText,
  Layers,
  LayoutDashboard,
  type LucideIcon,
  Megaphone,
  Plus,
  Settings,
  UserCog,
  Users,
  Workflow,
} from 'lucide-react';

export interface Destination {
  name: string;
  href: string;
  icon: LucideIcon;
  /** Other words the command palette finds it by. */
  keywords: string;
  /** Pressed one after the other, anywhere outside a text field. */
  shortcut: [string, string];
}

export interface Page extends Destination {
  /** What one item on this page is called, when it has a page of its own at `href/:id`. */
  item?: string;
}

/** The sidebar, top to bottom. */
export const NAV_SECTIONS: {title?: string; pages: Page[]}[] = [
  {
    pages: [
      {name: 'Dashboard', href: '/', icon: LayoutDashboard, keywords: 'home overview', shortcut: ['G', 'D']},
      {name: 'Activity', href: '/activity', icon: Activity, keywords: 'log events', shortcut: ['G', 'L']},
      {name: 'Analytics', href: '/analytics', icon: BarChart3, keywords: 'stats metrics', shortcut: ['G', 'A']},
    ],
  },
  {
    title: 'Audience',
    pages: [
      {
        name: 'Contacts',
        href: '/contacts',
        icon: Users,
        keywords: 'subscribers people',
        shortcut: ['G', 'C'],
        item: 'Contact',
      },
      {
        name: 'Segments',
        href: '/segments',
        icon: Layers,
        keywords: 'groups filters',
        shortcut: ['G', 'S'],
        item: 'Segment',
      },
    ],
  },
  {
    title: 'Messaging',
    pages: [
      {
        name: 'Campaigns',
        href: '/campaigns',
        icon: Megaphone,
        keywords: 'broadcast newsletter',
        shortcut: ['G', 'M'],
        item: 'Campaign',
      },
      {
        name: 'Workflows',
        href: '/workflows',
        icon: Workflow,
        keywords: 'automation trigger',
        shortcut: ['G', 'W'],
        item: 'Workflow',
      },
      {
        name: 'Templates',
        href: '/templates',
        icon: FileText,
        keywords: 'email design',
        shortcut: ['G', 'T'],
        item: 'Template',
      },
    ],
  },
];

export const SETTINGS_PAGE: Page = {
  name: 'Settings',
  href: '/settings',
  icon: Settings,
  keywords: 'config project billing',
  shortcut: ['G', ','],
};

const ACCOUNT_PAGE: Page = {
  name: 'Account',
  href: '/account',
  icon: UserCog,
  keywords: 'profile password delete account me',
  shortcut: ['G', 'U'],
};

export const PAGES: Page[] = [...NAV_SECTIONS.flatMap(section => section.pages), SETTINGS_PAGE, ACCOUNT_PAGE];

export const CREATE_ACTIONS: Destination[] = [
  {
    name: 'New campaign',
    href: '/campaigns/create',
    icon: Plus,
    keywords: 'create broadcast',
    shortcut: ['N', 'C'],
  },
  {
    name: 'New template',
    href: '/templates/create',
    icon: Plus,
    keywords: 'create email design',
    shortcut: ['N', 'T'],
  },
  {name: 'New segment', href: '/segments/new', icon: Plus, keywords: 'create group filter', shortcut: ['N', 'S']},
  {name: 'New workflow', href: '/workflows', icon: Plus, keywords: 'create automation trigger', shortcut: ['N', 'W']},
];

/** What to call a path before its page has loaded, or null for one nobody navigates back to. */
export function pathLabel(pathname: string): string | null {
  const exact = [...PAGES, ...CREATE_ACTIONS].find(destination => destination.href === pathname);
  if (exact) return exact.name;

  const [, section, id, ...rest] = pathname.split('/');
  return (id && rest.length === 0 && PAGES.find(page => page.href === `/${section}`)?.item) || null;
}
