import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {getThemePreference, setThemePreference} from '../theme';
import {themeScript} from '../theme-script';

/** A cookie jar that refuses public suffixes and foreign domains, as browsers do. */
function stubPage({hostname, prefersDark = false, pathname = '/'}: {hostname: string; prefersDark?: boolean; pathname?: string}) {
  const jar = new Map<string, string>();
  const classes = new Set<string>();
  const dataset: Record<string, string> = {};
  const key = (domain: string) => domain || '(host)';

  vi.stubGlobal('location', {hostname, pathname, protocol: 'https:'});
  vi.stubGlobal('matchMedia', (query: string) => ({matches: query.includes('reduced-motion') || prefersDark}));
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => callback());
  vi.stubGlobal('window', {dispatchEvent: () => true});
  vi.stubGlobal('document', {
    documentElement: {
      dataset,
      classList: {
        contains: (name: string) => classes.has(name),
        add: (name: string) => classes.add(name),
        remove: (name: string) => classes.delete(name),
        toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
      },
    },
    querySelector: () => null,
    get cookie() {
      return [...jar.values()].map(value => `plunk-theme=${value}`).join('; ');
    },
    set cookie(line: string) {
      const value = /^plunk-theme=([^;]*)/.exec(line)?.[1] ?? '';
      const domain = /domain=([^;]*)/.exec(line)?.[1] ?? '';
      if (domain && (['.com', '.uk', '.co.uk'].includes(domain) || !`.${hostname}`.endsWith(domain))) return;
      if (line.includes('max-age=0')) jar.delete(key(domain));
      else jar.set(key(domain), value);
    },
  });

  return {jar, isDark: () => classes.has('dark'), isLocked: () => dataset.themeLocked === 'light'};
}

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

describe('setThemePreference', () => {
  it.each([
    ['next-app.useplunk.com', '.useplunk.com'],
    ['plunk.example.co.uk', '.example.co.uk'],
    ['localhost', '(host)'],
    ['192.168.1.20', '(host)'],
  ])('on %s, saves the choice on %s only', (hostname, domain) => {
    const {jar} = stubPage({hostname});

    setThemePreference('dark');

    expect([...jar]).toEqual([[domain, 'dark']]);
    expect(getThemePreference()).toBe('dark');
  });

  it('forgets the choice for system, and follows the device again', () => {
    const page = stubPage({hostname: 'www.useplunk.com', prefersDark: true});

    setThemePreference('light');
    expect(page.isDark()).toBe(false);

    setThemePreference('system');
    expect(page.jar.size).toBe(0);
    expect(getThemePreference()).toBe('system');
    expect(page.isDark()).toBe(true);
  });
});

describe('themeScript', () => {
  const run = (lightPaths?: string[]) => new Function(themeScript(lightPaths))();

  it('follows the device until someone chooses', () => {
    const page = stubPage({hostname: 'localhost', prefersDark: true});
    run();
    expect(page.isDark()).toBe(true);
  });

  it('puts the choice above the device', () => {
    const page = stubPage({hostname: 'localhost', prefersDark: true});
    page.jar.set('(host)', 'light');
    run();
    expect(page.isDark()).toBe(false);
  });

  it('keeps the always-light pages light, whatever was chosen', () => {
    const page = stubPage({hostname: 'localhost', prefersDark: true, pathname: '/unsubscribe/123'});
    page.jar.set('(host)', 'dark');
    run(['unsubscribe']);
    expect(page.isDark()).toBe(false);
    expect(page.isLocked()).toBe(true);
  });
});
