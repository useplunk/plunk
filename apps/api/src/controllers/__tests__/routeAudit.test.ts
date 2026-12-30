import {readdirSync, readFileSync, statSync} from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';

/**
 * Every route a secret key can reach must say what the key needs (requirePermission,
 * requireAnyPermission), that any key may call it (anySecretKey) or that no key may (dashboardOnly). Reading the source rather than the router means a new route fails
 * here before it ships without a decision.
 */

const CONTROLLERS = path.resolve(__dirname, '..');
const KEY_AUTH = /\b(requireAuth|requireSecretKey)\b/;
const GUARD = /\b(requirePermission\(|requireAnyPermission\(|anySecretKey\b|dashboardOnly\b)/;
const LATER = /\b(\w*RateLimit|idempotency)\b/;

function controllerFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const full = path.join(dir, name);
    if (name === '__tests__') return [];
    if (statSync(full).isDirectory()) return controllerFiles(full);
    return name.endsWith('.ts') ? [full] : [];
  });
}

interface RouteDeclaration {
  file: string;
  route: string;
  middleware: string[];
}

function routes(): RouteDeclaration[] {
  const found: RouteDeclaration[] = [];
  for (const file of controllerFiles(CONTROLLERS)) {
    const source = readFileSync(file, 'utf8');
    const pattern = /@(Get|Post|Put|Patch|Delete)\(([^)]*)\)\s*(?:@\w+\s*)*?@Middleware\(\[([\s\S]*?)\]\)/g;
    for (const match of source.matchAll(pattern)) {
      const middleware = match[3]!
        .split(/,(?![^(]*\))/)
        .map(part => part.trim())
        .filter(Boolean);
      found.push({file: path.relative(CONTROLLERS, file), route: `${match[1]} ${match[2]}`, middleware});
    }
  }
  return found;
}

describe('route audit', () => {
  const all = routes();
  const keyRoutes = all.filter(r => r.middleware.some(m => KEY_AUTH.test(m)));

  it('finds the key-accessible routes', () => {
    expect(keyRoutes.length).toBeGreaterThanOrEqual(100);
  });

  it('gives every key-accessible route requirePermission or dashboardOnly', () => {
    const unguarded = keyRoutes.filter(r => !r.middleware.some(m => GUARD.test(m)));
    expect(unguarded.map(r => `${r.file} ${r.route}`)).toEqual([]);
  });

  it('checks permissions right after authentication, before rate limits and idempotency', () => {
    const misplaced = keyRoutes.filter(r => {
      const auth = r.middleware.findIndex(m => KEY_AUTH.test(m));
      const guard = r.middleware.findIndex(m => GUARD.test(m));
      const later = r.middleware.findIndex(m => LATER.test(m));
      return guard !== auth + 1 || (later !== -1 && later < guard);
    });
    expect(misplaced.map(r => `${r.file} ${r.route}: ${r.middleware.join(', ')}`)).toEqual([]);
  });

  // These have no permission to check, so the route itself has to apply what the user allowed
  it('lets connected AI apps use two account routes only', () => {
    const connected = all.filter(r => r.middleware.includes('isAuthenticatedOrConnected'));
    expect(connected.map(r => `${r.file} ${r.route}`)).toEqual([
      "Users.ts Get '@me/projects'",
      "Users.ts Post '@me/projects'",
    ]);
  });

  it('keeps team members dashboard-only', () => {
    const members = keyRoutes.filter(r => r.file === 'Projects.ts' && r.route.includes('members'));
    expect(members).toHaveLength(4);
    for (const route of members) {
      expect(route.middleware).toContain('dashboardOnly');
    }
  });
});
