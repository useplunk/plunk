import type {BaseLayoutProps} from 'fumadocs-ui/layouts/shared';

export const REPO_URL = 'https://github.com/useplunk/plunk';
export const WEBSITE_URL = 'https://www.useplunk.com';
export const DISCORD_URL = 'https://useplunk.com/discord';

export function baseOptions(): BaseLayoutProps {
  return {
    themeSwitch: {enabled: false},
    githubUrl: REPO_URL,
  };
}
