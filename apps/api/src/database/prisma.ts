import {PrismaClient} from '@prisma/client';

// projects.secret is the legacy plaintext key. Omitting it here keeps it out of every project
// response and cache; only the legacy-key fallback in ApiKeyService asks for it explicitly.
export const prisma = new PrismaClient({omit: {project: {secret: true}}});
