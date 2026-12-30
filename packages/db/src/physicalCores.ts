import {readFileSync} from 'node:fs';
import {availableParallelism} from 'node:os';

/** Hyper-threads do not count, as in Prisma 6: a pool twice the size could exhaust the server's connections. */
export function physicalCores(): number {
  try {
    const cores = new Set(
      readFileSync('/proc/cpuinfo', 'utf8')
        .split('\n\n')
        .map(cpu => [/^physical id\s*:.*$/m.exec(cpu)?.[0], /^core id\s*:.*$/m.exec(cpu)?.[0]])
        .filter(([, core]) => core)
        .map(ids => ids.join()),
    );
    if (cores.size > 0) return cores.size;
  } catch {
    // Not Linux
  }
  return availableParallelism();
}
