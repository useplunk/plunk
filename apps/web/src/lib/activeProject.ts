const STORAGE_KEY = 'activeProjectId';

// A link to something in a project says which one (?project=), as the MCP server's links do. Stored before
// anything is fetched, then dropped from the address so that reloading doesn't undo a later switch.
if (typeof window !== 'undefined') {
  const url = new URL(window.location.href);
  const linked = url.searchParams.get('project');
  if (linked) {
    localStorage.setItem(STORAGE_KEY, linked);
    url.searchParams.delete('project');
    window.history.replaceState(window.history.state, '', url);
  }
}

/** The project every API request is made for. network.ts sends it as X-Project-Id. */
export function getActiveProjectId(): string | null {
  return typeof window === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
}

export function storeActiveProjectId(projectId: string): void {
  localStorage.setItem(STORAGE_KEY, projectId);
}

export function clearActiveProjectId(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export interface ActiveProjectChoice<T> {
  project: T;
  persist: boolean;
}

/**
 * Picks the project to activate once the user's projects have loaded.
 *
 * `persist` is true when the stored id is missing (e.g. after signing out, or in a new browser)
 * or no longer points at one of the user's projects. The caller then has to store the new id,
 * which network.ts sends as X-Project-Id, and fetch again whatever was requested without it.
 */
export function pickActiveProject<T extends {id: string}>(
  projects: T[],
  storedProjectId: string | null,
): ActiveProjectChoice<T> | null {
  const fallback = projects[0];
  if (!fallback) return null;

  const stored = storedProjectId ? projects.find(p => p.id === storedProjectId) : undefined;
  if (stored) return {project: stored, persist: false};

  return {project: fallback, persist: true};
}
