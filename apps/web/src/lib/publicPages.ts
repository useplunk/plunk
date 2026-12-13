export type PublicPage = 'subscribe' | 'unsubscribe' | 'manage';

/** The hosted page where a contact changes their own subscription. */
export function publicPageUrl(page: PublicPage, contactId: string): string {
  return `${window.location.origin}/${page}/${contactId}`;
}
