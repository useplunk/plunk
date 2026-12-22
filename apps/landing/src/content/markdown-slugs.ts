import {FEATURES} from './features';

/** The pages with a Markdown version. Apart from their text, so the middleware and footer don't load it. */
const MARKDOWN_SLUGS = ['index', 'pricing', 'changelog', ...FEATURES.map(({slug}) => `features/${slug}` as const)] as const;

export type MarkdownSlug = (typeof MARKDOWN_SLUGS)[number];

const slugs: ReadonlySet<string> = new Set(MARKDOWN_SLUGS);

/** `/features/smtp/` → `features/smtp`; the homepage is `index`. */
export function markdownSlug(pathname: string): string {
  return pathname.replace(/^\/+|\/+$/g, '') || 'index';
}

export function hasMarkdownVariant(pathname: string): boolean {
  return slugs.has(markdownSlug(pathname));
}

/** Where a page's Markdown version is served, or null when it has none. Query and hash are ignored. */
export function markdownHref(path: string): string | null {
  const slug = markdownSlug(path.split(/[?#]/)[0] ?? '');
  return slugs.has(slug) ? `/${slug}.md` : null;
}
