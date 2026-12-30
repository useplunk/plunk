import 'dotenv/config';
import {defineConfig} from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    // Migrations take locks a connection pooler breaks, so they need the direct connection.
    // Not read through Prisma's env(), which fails `prisma generate` in a build that has no database.
    url: process.env.DIRECT_DATABASE_URL ?? '',
  },
});
