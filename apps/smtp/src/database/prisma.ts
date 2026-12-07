import {PrismaClient} from '@plunk/db';

// projects.secret is the legacy plaintext key; keys are checked by hash in api_keys.
export const prisma = new PrismaClient({omit: {project: {secret: true}}});
