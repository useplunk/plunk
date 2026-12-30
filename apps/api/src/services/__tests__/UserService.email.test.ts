import {randomUUID} from 'node:crypto';

import {describe, expect, it} from 'vitest';

import {getPrismaClient} from '../../../../../test/helpers';
import {UserService} from '../UserService';

describe('UserService lookups by email', () => {
  const prisma = getPrismaClient();

  const createUser = (email: string) =>
    prisma.user.create({data: {email, type: 'PASSWORD', password: 'not-a-real-hash'}});

  it('ignores case, also for an address stored with capitals', async () => {
    const id = randomUUID();
    const user = await createUser(`Jane.Doe-${id}@Example.com`);

    expect((await UserService.email(`jane.doe-${id}@example.com`))?.id).toBe(user.id);
    expect((await UserService.withPassword({email: `JANE.DOE-${id}@example.com`}))?.id).toBe(user.id);
  });

  it('does not treat an underscore as a wildcard', async () => {
    const id = randomUUID();
    await createUser(`jane.doe-${id}@example.com`);

    expect(await UserService.email(`jane_doe-${id}@example.com`)).toBeNull();
    expect(await UserService.withPassword({email: `jane_doe-${id}@example.com`})).toBeUndefined();
  });

  it('finds an address that contains an underscore', async () => {
    const id = randomUUID();
    const user = await createUser(`jane_doe-${id}@example.com`);

    expect((await UserService.email(`jane_doe-${id}@example.com`))?.id).toBe(user.id);
  });
});
