import {createPrismaClient} from '@plunk/db';

const {DATABASE_URL} = process.env;
if (!DATABASE_URL) {
  throw new Error('DATABASE_URL is not defined in environment variables');
}

export const prisma = createPrismaClient(DATABASE_URL);
