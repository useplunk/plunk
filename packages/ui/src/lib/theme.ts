import {useSyncExternalStore} from 'react';

import {COOKIE} from './theme-script';

/** What someone picked. `system` follows the device, and is what everyone has until they pick. */
export type ThemePreference = 'system' | 'light' | 'dark';

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;
const CHANGE_EVENT = 'plunk:theme-changed';

export function getThemePreference(): ThemePreference {
  const match = /(?:^|; )plunk-theme=(light|dark)/.exec(document.cookie);
  return (match?.[1] as ThemePreference | undefined) ?? 'system';
}

function resolveDark(): boolean {
  if (document.documentElement.dataset.themeLocked) return false;
  const preference = getThemePreference();
  return preference === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : preference === 'dark';
}

function paint(dark: boolean) {
  document.documentElement.classList.toggle('dark', dark);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-dark]');
  if (meta) meta.content = (dark ? meta.dataset.dark : meta.dataset.light) ?? meta.content;
}

/** Brings the page in line with the preference, as one cross-fade where the browser can do it. */
function applyTheme() {
  const root = document.documentElement;
  const dark = resolveDark();
  if (root.classList.contains('dark') === dark) return;

  root.classList.add('theme-switching');
  const done = () => root.classList.remove('theme-switching');

  if ('startViewTransition' in document && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.startViewTransition(() => paint(dark)).finished.then(done, done);
    return;
  }
  paint(dark);
  // Two frames: the new colours have to be on screen before transitions come back.
  requestAnimationFrame(() => requestAnimationFrame(done));
}

/**
 * The domains to try for the cookie, widest first: `.com`, `.useplunk.com`, `.www.useplunk.com`. Browsers
 * refuse public suffixes, so the first one that sticks is the domain our apps share, on any self-hosted
 * domain too. `''` is the host itself, for localhost and IP addresses.
 */
function cookieDomains(): string[] {
  const {hostname} = location;
  if (!hostname.includes('.') || /^[\d.]+$/.test(hostname)) return [''];
  const labels = hostname.split('.');
  return [...labels.map((_, index) => `; domain=.${labels.slice(index).join('.')}`).reverse(), ''];
}

export function setThemePreference(preference: ThemePreference) {
  const secure = location.protocol === 'https:' ? '; secure' : '';
  for (const domain of cookieDomains()) {
    document.cookie = `${COOKIE}=; path=/; max-age=0${domain}`;
  }
  if (preference !== 'system') {
    for (const domain of cookieDomains()) {
      document.cookie = `${COOKIE}=${preference}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax${secure}${domain}`;
      if (getThemePreference() === preference) break;
    }
  }
  applyTheme();
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * Follows the device while the preference is `system`, and picks up a choice made in another tab or on
 * another of our subdomains once this tab is looked at again. Runs once per app; returns its cleanup.
 */
export function watchTheme(): () => void {
  // The head script has run, but a framework that rebuilds <html>, as Next does for a 404, drops its class.
  paint(resolveDark());

  const device = matchMedia('(prefers-color-scheme: dark)');
  const sync = () => {
    if (document.visibilityState === 'hidden') return;
    applyTheme();
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };
  device.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  return () => {
    device.removeEventListener('change', sync);
    document.removeEventListener('visibilitychange', sync);
  };
}

function subscribe(callback: () => void) {
  window.addEventListener(CHANGE_EVENT, callback);
  return () => window.removeEventListener(CHANGE_EVENT, callback);
}

/** Whether the page is dark, for embeds that take a theme and can't read our CSS. `false` on the server. */
export function useIsDark(): boolean {
  return useSyncExternalStore(subscribe, resolveDark, () => false);
}

/** The preference, or `undefined` during the server render, when it can't be known. */
export function useThemePreference(): ThemePreference | undefined {
  return useSyncExternalStore(subscribe, getThemePreference, () => undefined);
}
