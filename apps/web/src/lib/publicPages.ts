export type PublicPage = 'subscribe' | 'unsubscribe' | 'manage';

/** The hosted page where a contact changes their own subscription. */
export function publicPagePath(page: PublicPage, contactId: string): string {
  return `/${page}/${contactId}`;
}

export function publicPageUrl(page: PublicPage, contactId: string): string {
  return window.location.origin + publicPagePath(page, contactId);
}
