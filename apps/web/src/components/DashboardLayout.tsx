import {useActiveProject} from '../lib/contexts/ActiveProjectProvider';
import {useConfig} from '../lib/hooks/useConfig';
import {useLogout} from '../lib/hooks/useLogout';
import {useUser} from '../lib/hooks/useUser';
import {WIKI_URI} from '../lib/constants';
import {Avatar} from './Avatar';
import {OnboardingBanner} from './onboarding/OnboardingBanner';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronsUpDown,
  FileText,
  Heart,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Plus,
  Settings,
  UserCog,
  Users,
  Workflow
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {useMemo, useState} from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@plunk/ui';

const menuItemClass = 'gap-2.5 px-2.5 py-2 cursor-pointer rounded-md text-neutral-700';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{className?: string}>;
}

interface NavSection {
  title?: string;
  items: NavItem[];
}

const navigation: NavSection[] = [
  {
    items: [
      {name: 'Dashboard', href: '/', icon: LayoutDashboard},
      {name: 'Activity', href: '/activity', icon: Activity},
      {name: 'Analytics', href: '/analytics', icon: BarChart3},
    ],
  },
  {
    title: 'Audience',
    items: [
      {name: 'Contacts', href: '/contacts', icon: Users},
      {name: 'Segments', href: '/segments', icon: Layers},
    ],
  },
  {
    title: 'Messaging',
    items: [
      {name: 'Campaigns', href: '/campaigns', icon: Megaphone},
      {name: 'Workflows', href: '/workflows', icon: Workflow},
      {name: 'Templates', href: '/templates', icon: FileText},
    ],
  },
];

function navLinkClass(isActive: boolean) {
  return `flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
    isActive ? 'bg-neutral-100 text-neutral-900' : 'text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900'
  }`;
}

export function DashboardLayout({children}: DashboardLayoutProps) {
  const router = useRouter();
  const {data: user} = useUser();
  const handleLogout = useLogout();
  const {data: config} = useConfig();
  const {activeProject, availableProjects, setActiveProject} = useActiveProject();
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  // Sort projects alphabetically by name
  const sortedProjects = useMemo(() => {
    return [...availableProjects].sort((a, b) => a.name.localeCompare(b.name));
  }, [availableProjects]);

  // Sidebar content (reusable for both desktop and mobile)
  const getSidebarContent = () => (
    <>
      {/* Logo */}
      <div className="h-16 flex items-center justify-between px-6 border-b border-neutral-200">
        <div className="flex items-center gap-2">
          <Image src="/assets/logo.png" alt="Plunk" width={28} height={28} className="rounded" />
          <h1 className="text-xl font-bold text-neutral-900">Plunk</h1>
        </div>
        <button
          onClick={() => document.dispatchEvent(new KeyboardEvent('keydown', {key: 'k', metaKey: true, bubbles: true}))}
          className="hidden lg:flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium text-neutral-400 bg-neutral-100 border border-neutral-200 rounded hover:bg-neutral-200 hover:text-neutral-600 transition-colors cursor-pointer"
        >
          <span>⌘</span>
          <span>K</span>
        </button>
      </div>

      {/* Project Switcher */}
      <div className="p-4 border-b border-neutral-200">
        <DropdownMenu>
          <DropdownMenuTrigger className="group w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg hover:bg-neutral-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <div className="h-8 w-8 rounded-lg bg-neutral-100 text-neutral-700 flex items-center justify-center text-xs font-medium flex-shrink-0">
                {activeProject?.name.charAt(0).toUpperCase() || 'P'}
              </div>
              <span className="font-medium text-neutral-900 truncate">{activeProject?.name || 'Select project'}</span>
            </div>
            <ChevronDown className="h-4 w-4 text-neutral-500 flex-shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="min-w-[var(--radix-dropdown-menu-trigger-width)] max-h-[400px] overflow-y-auto"
          >
            {sortedProjects.map(project => (
              <DropdownMenuItem
                key={project.id}
                onSelect={() => setActiveProject(project)}
                className="gap-2 px-3 py-2 cursor-pointer"
              >
                <div className="h-6 w-6 rounded-md bg-neutral-100 text-neutral-700 flex items-center justify-center text-xs font-medium flex-shrink-0">
                  {project.name.charAt(0).toUpperCase()}
                </div>
                <span className="text-neutral-900 text-left flex-1 truncate">{project.name}</span>
                {activeProject?.id === project.id && (
                  <div className="ml-auto h-1.5 w-1.5 rounded-full bg-neutral-900 flex-shrink-0" />
                )}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild className="gap-2 px-3 py-2 cursor-pointer text-neutral-700">
              <Link href="/projects/create" onClick={() => setShowMobileMenu(false)}>
                <Plus className="h-4 w-4" />
                <span>Create project</span>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto">
        {navigation.map((section, sectionIndex) => (
          <div key={sectionIndex} className={sectionIndex > 0 ? 'mt-6' : ''}>
            {section.title && (
              <p className="px-3 mb-2 text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                {section.title}
              </p>
            )}
            <div className="space-y-1">
              {section.items.map(item => {
                const isActive =
                  item.href === '/' ? router.pathname === item.href : router.pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={() => setShowMobileMenu(false)}
                    className={navLinkClass(isActive)}
                  >
                    <Icon className="h-5 w-5" />
                    {item.name}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Project settings, then the account menu: everything about the signed-in person lives behind it */}
      <div className="border-t border-neutral-200 p-3 space-y-1">
        <Link
          href="/settings"
          onClick={() => setShowMobileMenu(false)}
          className={navLinkClass(router.pathname.startsWith('/settings'))}
        >
          <Settings className="h-5 w-5" />
          Settings
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger
            className={`group w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors hover:bg-neutral-50 data-[state=open]:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
              router.pathname.startsWith('/account') ? 'bg-neutral-100' : ''
            }`}
          >
            <Avatar seed={user?.email ?? ''} size={20} />
            <span className="flex-1 min-w-0 text-left truncate font-medium text-neutral-900" title={user?.email}>
              {user?.email ?? 'Account'}
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-neutral-400 transition-colors group-hover:text-neutral-600" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="start"
            sideOffset={6}
            className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-56 rounded-lg"
          >
            {user && (
              <>
                <div className="flex items-center gap-3 px-2.5 pt-2 pb-2.5">
                  <Avatar seed={user.email} size={32} />
                  <p className="min-w-0 truncate text-sm font-medium text-neutral-900" title={user.email}>
                    {user.email}
                  </p>
                </div>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuItem asChild className={menuItemClass}>
              <Link href="/account" onClick={() => setShowMobileMenu(false)}>
                <UserCog className="h-4 w-4 text-neutral-500" />
                <span>Account settings</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className={menuItemClass}>
              <a href={WIKI_URI} target="_blank" rel="noopener noreferrer">
                <BookOpen className="h-4 w-4 text-neutral-500" />
                <span className="flex-1">Documentation</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-neutral-400" />
              </a>
            </DropdownMenuItem>
            {config?.features.sponsor.enabled && (
              <DropdownMenuItem asChild className={menuItemClass}>
                <a href="https://github.com/sponsors/driaug" target="_blank" rel="noopener noreferrer">
                  <Heart className="h-4 w-4 text-neutral-500" />
                  <span className="flex-1">Sponsor</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-neutral-400" />
                </a>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void handleLogout()} className={menuItemClass}>
              <LogOut className="h-4 w-4 text-neutral-500" />
              <span>Log out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );

  return (
    <div className="flex h-screen bg-neutral-50">
      {/* Desktop Sidebar - Hidden on mobile */}
      <div className="hidden lg:flex w-64 bg-white border-r border-neutral-200 flex-col">
        {getSidebarContent()}
      </div>

      {/* Mobile Sidebar Overlay: always mounted so it can fade out with the drawer instead of vanishing. */}
      <div
        className={`fixed inset-0 z-40 bg-black/50 transition-opacity duration-300 ease-drawer lg:hidden ${
          showMobileMenu ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={() => setShowMobileMenu(false)}
        aria-hidden="true"
      />

      {/* Mobile Sidebar */}
      <div
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white transition-transform duration-300 ease-drawer motion-reduce:transition-none lg:hidden ${
          showMobileMenu ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col h-full">{getSidebarContent()}</div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Mobile Header - Only visible on mobile */}
        <div className="lg:hidden h-16 bg-white border-b border-neutral-200 flex items-center px-4">
          <button
            onClick={() => setShowMobileMenu(true)}
            className="p-2 rounded-lg hover:bg-neutral-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label="Open menu"
          >
            <Menu className="h-6 w-6 text-neutral-900" />
          </button>
          <div className="flex items-center gap-2 ml-4">
            <Image src="/assets/logo.png" alt="Plunk" width={24} height={24} className="rounded" />
            <h1 className="text-lg font-bold text-neutral-900">Plunk</h1>
          </div>
        </div>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
            <OnboardingBanner />
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
