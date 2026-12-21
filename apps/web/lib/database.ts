import 'server-only';
import { createPrismaClient } from '@gw2me/database/setup';
import { env } from './env';

// https://pris.ly/d/help/next-js-best-practices

type PrismaClient = ReturnType<typeof createPrismaClient>;

// keep the client on `globalThis` during development so HMR doesn't create new connection pools
const globalForPrisma = globalThis as unknown as {
  db: PrismaClient | undefined,
};

/**
 * Get the database client.
 *
 * The database is only available at runtime: during the build `env()` calls `connection()`,
 * which stops prerendering at this point and marks the surrounding page/section as dynamic.
 */
export async function database(): Promise<PrismaClient> {
  const url = await env('DATABASE_URL');

  return globalForPrisma.db ??= createPrismaClient(url);
}
