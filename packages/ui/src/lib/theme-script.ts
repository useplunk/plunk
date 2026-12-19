/**
 * A cookie rather than localStorage, because the site, the dashboard and the docs are separate subdomains
 * and the choice has to follow people between them. Only holds `light` or `dark`; no cookie means `system`.
 */
export const COOKIE = 'plunk-theme';

/**
 * Sets the theme before the first paint, so a dark page never flashes white. Goes in <head> as an inline
 * script, which is why it is a string and repeats `resolveDark` in theme.ts. `lightPaths` are the first path
 * segments of pages that are always light.
 */
export function themeScript(lightPaths: string[] = []): string {
  return `(function(){try{var r=document.documentElement;if(${JSON.stringify(lightPaths)}.indexOf(location.pathname.split('/')[1])>-1){r.dataset.themeLocked='light';return}var m=document.cookie.match(/(?:^|; )${COOKIE}=(light|dark)/);var d=m?m[1]==='dark':matchMedia('(prefers-color-scheme: dark)').matches;r.classList.toggle('dark',d);var c=document.querySelector('meta[name="theme-color"][data-dark]');if(c&&d)c.content=c.dataset.dark}catch(e){}})()`;
}
