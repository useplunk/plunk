import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Kbd,
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
  ThemeSwitch,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  cn,
} from '@plunk/ui';
import {
  BookOpen,
  ChevronsUpDown,
  ExternalLink,
  Heart,
  ListChecks,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  UserCog,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {type ReactNode, useCallback, useEffect, useMemo, useState} from 'react';

import {WIKI_URI} from '../lib/constants';
import {useActiveProject} from '../lib/contexts/ActiveProjectProvider';
import {useConfig} from '../lib/hooks/useConfig';
import {usePersistentState} from '../lib/hooks/usePersistentState';
import {useUser} from '../lib/hooks/useUser';
import {NAV_SECTIONS, type Page, SETTINGS_PAGE} from '../lib/navigation';
import {logout} from '../lib/session';

import {Avatar} from './Avatar';
import {useOpenCommandPalette} from './CommandPalette';
import {OnboardingBanner} from './onboarding/OnboardingBanner';
import {useOnboarding} from './onboarding/useOnboarding';

const menuItemClass = 'gap-2.5 px-2.5 py-2 cursor-pointer rounded-md text-neutral-700';

type SidebarState = 'expanded' | 'collapsed';
const isSidebarState = (value: string): value is SidebarState => value === 'expanded' || value === 'collapsed';

/**
 * A row of the sidebar. Its icon sits on the centre line of the collapsed sidebar, and the row clips
 * everything after it, so collapsing only takes the label away and the icon stays where it was.
 */
const rowClass =
  'flex w-full items-center gap-3 overflow-hidden whitespace-nowrap px-3 h-9 text-sm font-medium rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&>svg]:shrink-0';
const rowIconClass = 'h-4.5 w-4.5';
const idleRowClass = 'text-neutral-600 hover:bg-hover hover:text-neutral-900';

/** The modifier of our shortcuts, as this keyboard prints it. */
function modifierKey() {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl ';
}

/**
 * The row last pressed, whose tooltip stays away until the pointer leaves it. Outside React because each
 * page mounts its own sidebar, and the tooltip would otherwise return on the page the press led to.
 */
let pressedRow: string | null = null;

/**
 * Names a control that shows only its icon. Always wraps it, so toggling doesn't remount the control and
 * drop focus. Opens on hover and when tabbed to, but not when focus merely returns, as from a closed menu.
 */
function RowTooltip({
  name,
  show,
  label = name,
  children,
}: {
  name: string;
  show: boolean;
  label?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  if (open && !show) setOpen(false);

  return (
    <Tooltip open={open && show} onOpenChange={setOpen}>
      <TooltipTrigger
        asChild
        // The control already carries this name, so a screen reader shouldn't hear it again as a description
        aria-describedby={undefined}
        // preventDefault keeps Radix from opening it
        onPointerMove={e => {
          if (!show || pressedRow === name) e.preventDefault();
        }}
        onPointerDown={() => {
          pressedRow = name;
        }}
        onPointerLeave={() => {
          pressedRow = null;
        }}
        onFocus={e => e.preventDefault()}
        onKeyUp={e => {
          if (e.key === 'Tab') setOpen(show);
        }}
      >
        {children}
      </TooltipTrigger>
      {show && (
        <TooltipContent side="right" sideOffset={8} className="pointer-events-none">
          {label}
        </TooltipContent>
      )}
    </Tooltip>
  );
}

function NavLink({page, collapsed, onNavigate}: {page: Page; collapsed: boolean; onNavigate: () => void}) {
  const {pathname} = useRouter();
  const isActive = page.href === '/' ? pathname === page.href : pathname.startsWith(page.href);

  return (
    <RowTooltip name={page.name} show={collapsed}>
      <Link
        href={page.href}
        onClick={onNavigate}
        aria-current={isActive ? 'page' : undefined}
        className={`${rowClass} ${isActive ? 'bg-neutral-100 text-neutral-900' : idleRowClass}`}
      >
        <page.icon className={rowIconClass} />
        {page.name}
      </Link>
    </RowTooltip>
  );
}

export function DashboardLayout({children}: {children: ReactNode}) {
  const router = useRouter();
  const {data: user} = useUser();
  const {data: config} = useConfig();
  const {activeProject, availableProjects, setActiveProject} = useActiveProject();
  const openCommandPalette = useOpenCommandPalette();
  const onboarding = useOnboarding();
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const closeMobileMenu = () => setShowMobileMenu(false);
  const modifier = modifierKey();
  const projectName = activeProject?.name || 'Select project';
  const searchLabel = (
    <>
      Search <Kbd className="ml-1">{modifier}K</Kbd>
    </>
  );

  const [sidebar, setSidebar] = usePersistentState<SidebarState>('plunk:sidebar', 'expanded', isSidebarState);
  const isCollapsed = sidebar === 'collapsed';
  const toggleSidebar = useCallback(
    () => setSidebar(isCollapsed ? 'expanded' : 'collapsed'),
    [isCollapsed, setSidebar],
  );

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'b' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.repeat) return;
      // In a text field or the email editor this is bold, or moves the caret
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;
      // Below `lg` the sidebar is the slide-in menu, which doesn't collapse
      if (!window.matchMedia('(min-width: 64rem)').matches) return;
      e.preventDefault();
      toggleSidebar();
    };

    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [toggleSidebar]);

  const sortedProjects = useMemo(() => {
    return [...availableProjects].sort((a, b) => a.name.localeCompare(b.name));
  }, [availableProjects]);

  // Sidebar content (reusable for both desktop and mobile)
  const getSidebarContent = ({isMobile, collapsed}: {isMobile: boolean; collapsed: boolean}) => (
    // Not hoverable: on the way to a tooltip, Radix ignores the rows the pointer crosses, so they'd show none
    <TooltipProvider delayDuration={300} disableHoverableContent>
      <div className="flex h-14 shrink-0 items-center justify-between pr-3 pl-[23px]">
        <Image
          src="/assets/logo.png"
          alt="Plunk"
          width={20}
          height={20}
          className="max-w-none shrink-0 rounded-sm dark:invert"
        />
        {!isMobile && !collapsed && (
          <RowTooltip name="Search" show label={searchLabel}>
            <button
              onClick={openCommandPalette}
              aria-label="Search"
              aria-keyshortcuts="Meta+K Control+K"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${idleRowClass}`}
            >
              <Search className={rowIconClass} />
            </button>
          </RowTooltip>
        )}
      </div>

      {/* Taller than the links and outlined like a select, so it stands out as the choice they all depend on */}
      <div className="shrink-0 px-3 pb-3">
        <DropdownMenu>
          <RowTooltip name="Project" show={collapsed} label={`Switch project: ${projectName}`}>
            <DropdownMenuTrigger
              aria-label={`Switch project: ${projectName}`}
              className={cn(
                rowClass,
                // Puts the tile on the icons' centre line and the name in line with their labels
                'group h-11 gap-[7px] border border-neutral-200 px-1.5 hover:bg-hover aria-expanded:bg-neutral-100',
              )}
            >
              <span
                aria-hidden
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-neutral-100 text-xs font-medium text-neutral-700 group-hover:bg-neutral-200 group-aria-expanded:bg-neutral-200"
              >
                {projectName.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate text-left text-neutral-900">{projectName}</span>
              <ChevronsUpDown className="mr-1 h-4 w-4 text-neutral-500 transition-colors group-hover:text-neutral-600" />
            </DropdownMenuTrigger>
          </RowTooltip>
          <DropdownMenuContent
            side={collapsed ? 'right' : 'bottom'}
            align="start"
            className={`${collapsed ? 'min-w-56' : 'min-w-[var(--radix-dropdown-menu-trigger-width)]'} max-h-[400px] overflow-y-auto`}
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
              <Link href="/projects/create" onClick={closeMobileMenu}>
                <Plus className="h-4 w-4" />
                <span>Create project</span>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* A thin scrollbar leaves room for the icons, where scrollbars take up space */}
      <nav
        aria-label="Main"
        className={`flex-1 px-3 pt-2 pb-4 overflow-x-hidden overflow-y-auto ${collapsed ? '[scrollbar-width:thin]' : ''}`}
      >
        {NAV_SECTIONS.map((section, sectionIndex) => (
          <div key={sectionIndex} className={sectionIndex > 0 ? 'mt-6' : ''}>
            {section.title && (
              <div className="relative mb-2">
                <p
                  className={`px-3 text-xs font-medium text-neutral-500 transition-opacity duration-150 motion-reduce:transition-none ${collapsed ? 'opacity-0' : ''}`}
                >
                  {section.title}
                </p>
                {collapsed && <div aria-hidden className="absolute inset-x-3 top-1/2 h-px bg-neutral-200" />}
              </div>
            )}
            <div className="space-y-1">
              {section.pages.map(page => (
                <NavLink key={page.name} page={page} collapsed={collapsed} onNavigate={closeMobileMenu} />
              ))}
            </div>
          </div>
        ))}
        <div className="mt-6 space-y-1">
          <NavLink page={SETTINGS_PAGE} collapsed={collapsed} onNavigate={closeMobileMenu} />
          {onboarding.phase === 'dismissed' && (
            <RowTooltip name="Finish setup" show={collapsed}>
              <button
                type="button"
                onClick={() => {
                  closeMobileMenu();
                  onboarding.choose(null);
                }}
                className={`${rowClass} ${idleRowClass}`}
              >
                <ListChecks className={rowIconClass} />
                Finish setup
              </button>
            </RowTooltip>
          )}
        </div>
      </nav>

      {/* What isn't about the project: the docs, the sidebar itself and the signed-in person */}
      <div className="shrink-0 border-t border-neutral-200 p-3 space-y-1">
        {/* The header has no room for search once collapsed, or beside the slide-in menu's close button */}
        {(isMobile || collapsed) && (
          <RowTooltip name="Search" show={collapsed} label={searchLabel}>
            <button
              onClick={() => {
                closeMobileMenu();
                openCommandPalette();
              }}
              aria-keyshortcuts="Meta+K Control+K"
              className={`${rowClass} ${idleRowClass}`}
            >
              <Search className={rowIconClass} />
              Search
            </button>
          </RowTooltip>
        )}
        <RowTooltip name="Documentation" show={collapsed}>
          <a href={WIKI_URI} target="_blank" rel="noopener noreferrer" className={`${rowClass} ${idleRowClass}`}>
            <BookOpen className={rowIconClass} />
            <span className="flex-1">Documentation</span>
            <ExternalLink className="h-3.5 w-3.5 text-neutral-400" />
          </a>
        </RowTooltip>
        {!isMobile && (
          <RowTooltip
            name="Toggle"
            show={collapsed}
            label={
              <>
                Expand sidebar <Kbd className="ml-1">{modifier}B</Kbd>
              </>
            }
          >
            {/* Named for what it does. No aria-expanded: every link stays available either way */}
            <button
              onClick={toggleSidebar}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-keyshortcuts="Meta+B Control+B"
              className={`${rowClass} ${idleRowClass}`}
            >
              {collapsed ? <PanelLeftOpen className={rowIconClass} /> : <PanelLeftClose className={rowIconClass} />}
              Collapse
            </button>
          </RowTooltip>
        )}
        <DropdownMenu>
          <RowTooltip name="Account" show={collapsed} label={user?.email ?? 'Account'}>
            <DropdownMenuTrigger
              aria-label={user ? `Account: ${user.email}` : 'Account'}
              className={`group ${rowClass} aria-expanded:bg-neutral-100 ${
                router.pathname.startsWith('/account') ? 'bg-neutral-100 text-neutral-900' : idleRowClass
              }`}
            >
              <Avatar seed={user?.email ?? ''} size={20} className="-mx-px" />
              <span className="flex-1 text-left">Account</span>
              <ChevronsUpDown className="h-4 w-4 shrink-0 text-neutral-400 transition-colors group-hover:text-neutral-600" />
            </DropdownMenuTrigger>
          </RowTooltip>
          <DropdownMenuContent
            side={collapsed ? 'right' : 'top'}
            align={collapsed ? 'end' : 'start'}
            sideOffset={6}
            className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-56 rounded-lg"
          >
            {user && (
              <>
                <div className="px-2.5 py-2">
                  <p className="text-xs text-neutral-500">Signed in as</p>
                  <p className="text-sm break-words text-neutral-900">{user.email}</p>
                </div>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuItem asChild className={menuItemClass}>
              <Link href="/account" onClick={closeMobileMenu}>
                <UserCog className="h-4 w-4 text-neutral-500" />
                <span>Account settings</span>
              </Link>
            </DropdownMenuItem>
            {config?.features.sponsor.enabled && (
              <DropdownMenuItem asChild className={menuItemClass}>
                <a href="https://github.com/sponsors/driaug" target="_blank" rel="noopener noreferrer">
                  <Heart className="h-4 w-4 text-neutral-500" />
                  <span className="flex-1">Sponsor</span>
                  <ExternalLink className="h-3.5 w-3.5 text-neutral-400" />
                </a>
              </DropdownMenuItem>
            )}
            <div className="flex items-center justify-between py-1 pr-1.5 pl-2.5 text-sm text-neutral-700">
              Theme
              <ThemeSwitch />
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void logout()} className={menuItemClass}>
              <LogOut className="h-4 w-4 text-neutral-500" />
              <span>Log out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </TooltipProvider>
  );

  return (
    <div className="flex h-screen bg-neutral-50">
      <div
        className={`hidden lg:flex shrink-0 ${isCollapsed ? 'w-16.5' : 'w-64'} overflow-hidden bg-white border-r border-neutral-200 flex-col transition-[width] duration-200 ease-out-quint motion-reduce:transition-none`}
      >
        {getSidebarContent({isMobile: false, collapsed: isCollapsed})}
      </div>

      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="lg:hidden h-16 bg-white border-b border-neutral-200 flex items-center px-4">
          <Sheet open={showMobileMenu} onOpenChange={setShowMobileMenu}>
            <SheetTrigger
              className="p-2 rounded-lg hover:bg-neutral-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              aria-label="Open menu"
            >
              <Menu className="h-6 w-6 text-neutral-900" />
            </SheetTrigger>
            <SheetContent side="left" aria-describedby={undefined}>
              <SheetTitle className="sr-only">Menu</SheetTitle>
              {getSidebarContent({isMobile: true, collapsed: false})}
            </SheetContent>
          </Sheet>
          <div className="flex min-w-0 items-center gap-2.5 ml-3">
            <Image src="/assets/logo.png" alt="Plunk" width={20} height={20} className="rounded-sm dark:invert" />
            <span className="truncate text-sm font-medium text-neutral-900">{projectName}</span>
          </div>
        </div>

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
