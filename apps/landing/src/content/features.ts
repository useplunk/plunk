/**
 * Every feature page, in menu order. The navbar, the footer and the links that close a feature
 * page all read this list.
 */
export const FEATURES = [
  {slug: 'transactional-email', title: 'Transactional email', description: 'Send from your app with one API call'},
  {
    slug: 'scheduling-and-throttling',
    title: 'Scheduling and throttling',
    description: 'Send later, or at most once a day',
  },
  {slug: 'campaigns', title: 'Campaigns', description: 'Newsletters and product updates'},
  {slug: 'workflows', title: 'Workflows', description: 'Automate email from product events'},
  {slug: 'segments', title: 'Segments', description: 'Audiences that stay up to date'},
  {slug: 'email-editor', title: 'Email editor', description: 'Visual and HTML in one editor'},
  {slug: 'inbound-email', title: 'Inbound email', description: 'Receive email at your domain'},
  {slug: 'smtp', title: 'SMTP', description: 'Send from any existing client'},
  {slug: 'mcp', title: 'MCP server', description: 'Send and check email from your AI agent'},
] as const;

export type Feature = (typeof FEATURES)[number];

export const featureHref = (feature: Feature) => `/features/${feature.slug}`;
