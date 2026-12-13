const RECENT_KEY = 'cmdPaletteRecents';
const MAX_RECENT = 5;

export interface RecentPage {
  label: string;
  href: string;
}

export function getRecentPages(): RecentPage[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as RecentPage[];
  } catch {
    return [];
  }
}

export function addRecentPage(page: RecentPage) {
  const current = getRecentPages().filter(p => p.href !== page.href);
  localStorage.setItem(RECENT_KEY, JSON.stringify([page, ...current].slice(0, MAX_RECENT)));
}

export function clearRecentPages() {
  localStorage.removeItem(RECENT_KEY);
}
