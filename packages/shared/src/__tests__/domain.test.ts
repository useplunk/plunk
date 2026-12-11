import {describe, expect, it} from 'vitest';

import {DomainSchemas} from '../schemas/index.js';

const projectId = '7f1c2b5e-4a3d-4c8e-9b1a-2d3e4f5a6b7c';

describe('DomainSchemas.create', () => {
  it('lowercases and trims the domain, since SES treats every casing as one identity', () => {
    const parsed = DomainSchemas.create.parse({projectId, domain: '  Victim.COM '});

    expect(parsed.domain).toBe('victim.com');
  });

  it('still rejects malformed domains', () => {
    expect(() => DomainSchemas.create.parse({projectId, domain: 'not a domain'})).toThrow();
    expect(() => DomainSchemas.create.parse({projectId, domain: '  '})).toThrow();
  });
});
