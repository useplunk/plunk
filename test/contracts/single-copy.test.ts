import {existsSync, readFileSync, realpathSync} from 'node:fs';
import path from 'node:path';

import {describe, expect, it} from 'vitest';

const root = path.resolve(__dirname, '../..');

/**
 * Packages that keep state in a module, or recognise their own objects by identity. With two copies in
 * one app each works on its own and they break together, which neither the build nor the types show.
 * To fix a failure, update the packages that pull in the older copy: `pnpm why -r <package>`.
 */
const SINGLE_COPY = [
  'react',
  'react-dom',
  'swr',
  'framer-motion',
  // Menus, selects and dialogs lock the page and trap focus together
  '@radix-ui/react-dismissable-layer',
  '@radix-ui/react-focus-scope',
  '@radix-ui/react-focus-guards',
  'react-remove-scroll',
  'aria-hidden',
  // The HTML email editor
  '@codemirror/state',
  '@codemirror/view',
  '@codemirror/language',
  '@lezer/common',
  '@lezer/highlight',
  // The visual email editor
  '@tiptap/core',
  'prosemirror-model',
  'prosemirror-state',
  'prosemirror-transform',
  'prosemirror-view',
];

/** The directory that `name` resolves to from `from`, as Node finds it. */
function locate(name: string, from: string): string | undefined {
  for (let dir = from; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, 'node_modules', name);
    if (existsSync(path.join(candidate, 'package.json'))) return realpathSync(candidate);
    if (dir === path.dirname(dir)) return undefined;
  }
}

/**
 * Every package directory an app's dependencies lead to. It reads node_modules and not the lockfile,
 * because a flat node_modules can hold the same version twice.
 */
function installed(app: string): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  const queue = [path.join(root, 'apps', app)];
  const seen = new Set(queue);
  for (const dir of queue) {
    const manifest = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
    for (const name of Object.keys({...manifest.dependencies, ...manifest.peerDependencies})) {
      const target = locate(name, dir);
      if (!target) continue;
      found.set(name, (found.get(name) ?? new Set()).add(path.relative(root, target)));
      if (!seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
    }
  }
  return found;
}

// The docs site is left out: it takes only the theme from @plunk/ui, so the Radix copies of
// @plunk/ui and Fumadocs never meet on a page.
describe.each(['web', 'landing'])('%s', app => {
  const packages = installed(app);

  it('finds the packages', () => {
    expect(packages.get('@radix-ui/react-dismissable-layer')?.size).toBeGreaterThan(0);
  });

  it.each(SINGLE_COPY)('has one copy of %s', name => {
    expect([...(packages.get(name) ?? [])].length, [...(packages.get(name) ?? [])].join(', ')).toBeLessThanOrEqual(1);
  });
});
