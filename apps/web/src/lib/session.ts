import {clearActiveProjectId} from './activeProject';
import {network} from './network';
import {clearRecentPages} from './recentPages';

/** Forgets everything this browser keeps about the signed-in user and returns to the login page. */
export function endSession(): void {
  clearActiveProjectId();
  clearRecentPages();
  // A hard navigation, so no SWR state survives into the login page. Otherwise the next
  // sign-in reuses the cached project list and the active project id is not stored again;
  // another user signing in would also see this one's cached data at first.
  window.location.href = '/auth/login';
}

/** Runs the local teardown even when the API call fails, so a logout always takes effect here. */
export async function logout(): Promise<void> {
  try {
    await network.fetch('POST', '/auth/logout');
  } catch {
    // The cookie may already be gone.
  }
  endSession();
}
