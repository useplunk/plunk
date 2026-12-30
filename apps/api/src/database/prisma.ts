import {createPrismaClient} from '@plunk/db';

import {DATABASE_URL} from '../app/constants.js';

export const prisma = createPrismaClient(DATABASE_URL);
