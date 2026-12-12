import type { PrismaClient } from "@prisma/client";
import { databaseUrlForClient, prisma } from "../src/prisma.js";

const TEST_DATABASE_NAME = "tickets_test";
const APPROVED_TEST_DATABASE_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function databaseHost(databaseUrl: string): string | undefined {
  try {
    const { hostname } = new URL(databaseUrl);
    // URL keeps IPv6 brackets; normalize so "::1" matches the allowlist.
    return hostname.startsWith("[") && hostname.endsWith("]")
      ? hostname.slice(1, -1)
      : hostname;
  } catch {
    return undefined;
  }
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

/**
 * Hard stop before any destructive test cleanup.
 *
 * A test process can hold clients for different URLs, so verify the
 * environment, the host of the client that will run the cleanup, and the
 * database that client is actually connected to. If any check fails, do not
 * run TRUNCATE/DELETE.
 */
export async function assertSafeToCleanDatabase(client: PrismaClient = prisma): Promise<void> {
  const failures: string[] = [];
  const nodeEnv = process.env.NODE_ENV;

  if (nodeEnv !== "test") {
    failures.push(`NODE_ENV must be "test" (received ${JSON.stringify(nodeEnv ?? null)})`);
  }

  // Check the client that will run the cleanup, not the env URL that some
  // other part of the test process might be using.
  const clientDatabaseUrl = databaseUrlForClient(client);
  if (!clientDatabaseUrl) {
    failures.push(
      "cleanup client was not created by createPrismaClient(), so its database host cannot be verified",
    );
  } else {
    const host = databaseHost(clientDatabaseUrl);
    if (!host) {
      failures.push("cleanup client DATABASE_URL must be a valid URL");
    } else if (!APPROVED_TEST_DATABASE_HOSTS.has(host)) {
      failures.push(
        `cleanup client DATABASE_URL host ${JSON.stringify(host)} is not an approved local database host ` +
          `(allowed: ${[...APPROVED_TEST_DATABASE_HOSTS].join(", ")})`,
      );
    }
  }

  if (failures.length > 0) {
    throw new Error(`Refusing destructive test cleanup:\n- ${failures.join("\n- ")}`);
  }

  // Ask PostgreSQL itself which database this connection really reached.
  const [row] = await client.$queryRaw<Array<{ current_database: string }>>`
    SELECT current_database() AS current_database
  `;

  if (row?.current_database !== TEST_DATABASE_NAME) {
    throw new Error(
      `Refusing destructive test cleanup: connected to ${JSON.stringify(row?.current_database ?? null)}, ` +
        `expected ${JSON.stringify(TEST_DATABASE_NAME)}`,
    );
  }
}

/**
 * Truncate all application tables in the test database.
 *
 * Always call assertSafeToCleanDatabase first. Migrations are preserved so the
 * next `prisma migrate deploy` still sees the applied history.
 */
export async function resetDatabase(client: PrismaClient = prisma): Promise<void> {
  await assertSafeToCleanDatabase(client);

  const tables = await client.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename <> '_prisma_migrations'
    ORDER BY tablename
  `;

  if (tables.length === 0) {
    return;
  }

  const targets = tables
    .map(({ tablename }) => `"public".${quoteIdentifier(tablename)}`)
    .join(", ");

  // Identifiers cannot be parameterized; names come from pg_tables and are quoted.
  await client.$executeRawUnsafe(`TRUNCATE TABLE ${targets} RESTART IDENTITY CASCADE`);
}
