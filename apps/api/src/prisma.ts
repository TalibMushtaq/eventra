import { PrismaClient } from "@prisma/client";
import { env } from "./env.js";

const clientDatabaseUrls = new WeakMap<PrismaClient, string>();

/**
 * Create an independent Prisma client with its own connection pool.
 *
 * The API shares the single `prisma` client below, but tests that need real
 * overlap (race conditions, concurrent requests) must create clients with this
 * factory so the queries do not queue on one connection.
 */
export function createPrismaClient(databaseUrl: string = env.DATABASE_URL): PrismaClient {
  const client = new PrismaClient({
    datasources: { db: { url: databaseUrl } },
    // Prisma error logs can include query arguments; keep raw errors out of logs.
    log: env.NODE_ENV === "development" ? ["warn"] : [],
  });
  clientDatabaseUrls.set(client, databaseUrl);
  return client;
}

/**
 * Return the exact datasource URL a client was created with.
 *
 * Cleanup safety must inspect the client that will execute TRUNCATE, not the
 * process environment, because a test can pass a client with a different URL.
 */
export function databaseUrlForClient(client: PrismaClient): string | undefined {
  return clientDatabaseUrls.get(client);
}

// One client per process: Prisma owns the pool, and the server reuses it.
export const prisma = createPrismaClient();

export async function connectPrisma(client: PrismaClient = prisma): Promise<void> {
  await client.$connect();
}

export async function disconnectPrisma(client: PrismaClient = prisma): Promise<void> {
  await client.$disconnect();
}
