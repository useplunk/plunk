import {describe, expect, it} from 'vitest';

import {statementNames} from '../statementNames.js';

describe('statementNames', () => {
  const times = (n: number, run: () => unknown) => Array.from({length: n}, run);

  it('names a statement once it keeps coming back', () => {
    const name = statementNames(100);
    expect(times(6, () => name({sql: 'SELECT 1'}))).toEqual([...Array(4).fill(''), 'plunk_0', 'plunk_0']);
  });

  it('stops at the limit and keeps what it named', () => {
    const name = statementNames(1);
    times(5, () => name({sql: 'a'}));
    expect(times(9, () => name({sql: 'b'})).at(-1)).toBe('');
    expect(name({sql: 'a'})).toBe('plunk_0');
  });
});
