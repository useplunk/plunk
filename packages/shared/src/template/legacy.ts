/**
 * Fallback renderer for templates Liquid cannot parse.
 *
 * Templates are authored by users and stored indefinitely, so a template that Liquid
 * refuses to parse must not take a campaign down with it. When parsing fails,
 * `renderTemplate` falls back to this function: plain `{{variable}}` and
 * `{{variable ?? default}}` placeholders still resolve, and anything Liquid-specific is
 * left as literal text. `validateTemplate` is what surfaces the actual error to the
 * author.
 *
 * Supports `{{variable}}`, `{{variable ?? defaultValue}}` and nested access
 * (`{{data.firstName}}`).
 */
export function renderLegacyTemplate(template: string, variables: Record<string, unknown>): string {
  return template.replace(/\{\{(.*?)\}\}/g, (_match, key) => {
    const [mainKey, defaultValue] = key.split('??').map((s: string) => s.trim());

    const getValue = (obj: Record<string, unknown>, path: string): unknown => {
      return path.split('.').reduce((current: Record<string, unknown> | unknown, segment) => {
        if (current && typeof current === 'object' && !Array.isArray(current)) {
          return (current as Record<string, unknown>)[segment];
        }
        return undefined;
      }, obj);
    };

    const value =
      getValue(variables, mainKey) || // Try as nested path (e.g., data.firstName)
      variables[mainKey] || // Try as top-level property
      (variables.data as Record<string, unknown>)?.[mainKey]; // Try in data object

    if (Array.isArray(value)) {
      return value.map((e: string) => `<li>${e}</li>`).join('\n');
    }

    return value ?? defaultValue ?? '';
  });
}
