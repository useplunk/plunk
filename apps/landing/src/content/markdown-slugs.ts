/** The pages with a Markdown version. Apart from their text, so the middleware and footer don't load it. */
const MARKDOWN_SLUGS = [
  'index',
  'pricing',
  'changelog',
  'features/transactional-email',
  'features/campaigns',
  'features/workflows',
  'features/segments',
  'features/scheduling-and-throttling',
  'features/inbound-email',
  'features/email-editor',
  'features/smtp',
  'features/mcp',
] as const;

export type MarkdownSlug = (typeof MARKDOWN_SLUGS)[number];

const slugs: ReadonlySet<string> = new Set(MARKDOWN_SLUGS);

export function hasMarkdownVariant(pathname: string): boolean {
  const slug = pathname.replace(/^\/+|\/+$/g, '') || 'index';
  return slugs.has(slug);
}
