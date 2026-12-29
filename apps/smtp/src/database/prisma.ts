import {createPrismaClient} from '@plunk/db';

export const prisma = createPrismaClient(process.env.DATABASE_URL ?? '');
