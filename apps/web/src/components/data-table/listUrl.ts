/** An API list address with the parameters that are set; empty ones are left out. */
export function listUrl(endpoint: string, params: Record<string, string | number | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== '') query.set(name, String(value));
  }
  return `${endpoint}?${query.toString()}`;
}
