import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

import {DomainSchemas} from '@plunk/shared';
import {describe, expect, it} from 'vitest';

import {HttpException, isZodError} from '../index.js';

// The MCP server depends on zod 4, a copy separate from the one @plunk/shared uses
const otherZod = createRequire(fileURLToPath(new URL('../../../../mcp/package.json', import.meta.url)))('zod') as {
  z: {object: (shape: object) => {safeParse: (value: unknown) => {error?: unknown}}; string: () => object};
};

describe('isZodError', () => {
  it('recognises a validation error from @plunk/shared', () => {
    const {error} = DomainSchemas.create.safeParse({domain: 'example.com'});
    expect(isZodError(error)).toBe(true);
  });

  it('recognises one from another copy of zod', () => {
    const {error} = otherZod.z.object({name: otherZod.z.string()}).safeParse({});
    expect(isZodError(error)).toBe(true);
  });

  it('leaves other errors alone', () => {
    expect(isZodError(new HttpException(400, 'Bad'))).toBe(false);
    expect(isZodError(new TypeError('x'))).toBe(false);
    expect(isZodError({name: 'ZodError', issues: []})).toBe(false);
  });
});
