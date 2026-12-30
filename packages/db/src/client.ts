import {PrismaPg} from '@prisma/adapter-pg';

import {PrismaClient} from './generated/client.js';
import {poolConfig} from './poolConfig.js';
import {serverOffersTls} from './serverOffersTls.js';
import {statementNames} from './statementNames.js';

/** Takes the same database URLs, with the same parameters, as Prisma 6 did. */
export function createPrismaClient(databaseUrl: string): PrismaClient {
  const {config, schema, preferTls, preparedStatements} = poolConfig(databaseUrl);
  const statementNameGenerator = statementNames(preparedStatements);

  return new PrismaClient({
    // Wraps the adapter's own factory, which has to know about TLS before it can ask the server
    adapter: {
      provider: 'postgres',
      adapterName: '@prisma/adapter-pg',
      connect: async () => {
        const ssl = preferTls && !(await serverOffersTls(databaseUrl)) ? false : config.ssl;
        return new PrismaPg({...config, ssl}, {schema, statementNameGenerator}).connect();
      },
    },
  });
}
