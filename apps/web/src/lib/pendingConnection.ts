const STORAGE_KEY = 'plunk_pending_connection';
/** The API forgets the request after an hour. */
const LIFETIME_MS = 60 * 60 * 1000;

/**
 * Remembers which app a person was connecting (/connect/:uid) while they log in, sign up or verify
 * their address first. In localStorage because the link in the verification email opens a new tab.
 */
export function rememberConnection(uid: string): void {
  localStorage.setItem(STORAGE_KEY, `${Date.now() + LIFETIME_MS}:${uid}`);
}

export function forgetConnection(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function pendingConnection(): string | null {
  const [, expiresAt, uid] = /^(\d+):([\w-]+)$/.exec(localStorage.getItem(STORAGE_KEY) ?? '') ?? [];
  return uid && Number(expiresAt) > Date.now() ? uid : null;
}
