import { PrismaClient } from "@prisma/client";
import { afterEach, describe, expect, it } from "vitest";
import { createPrismaClient } from "../src/prisma.js";
import { assertSafeToCleanDatabase, resetDatabase } from "./database.js";

const openedClients: PrismaClient[] = [];

function makeClient(databaseUrl?: string): PrismaClient {
  const client = databaseUrl ? createPrismaClient(databaseUrl) : createPrismaClient();
  openedClients.push(client);
  return client;
}

function restoreEnv(name: "NODE_ENV", value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

afterEach(async () => {
  await Promise.all(openedClients.splice(0).map((client) => client.$disconnect()));
});

describe("test database cleanup guard", () => {
  it("allows cleanup against the live tickets_test database", async () => {
    const client = makeClient();

    await expect(assertSafeToCleanDatabase(client)).resolves.toBeUndefined();
    await expect(resetDatabase(client)).resolves.toBeUndefined();
  });

  it("aborts when NODE_ENV is not test", async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";

    try {
      await expect(assertSafeToCleanDatabase(makeClient())).rejects.toThrow(/NODE_ENV/);
    } finally {
      restoreEnv("NODE_ENV", previousNodeEnv);
    }
  });

  it("aborts when the cleanup client points at a non-local host despite a local env URL", async () => {
    // process.env.DATABASE_URL still points at the approved local test database.
    const remoteUrl = "postgresql://app:app@db.example.com:5432/tickets_test";

    await expect(assertSafeToCleanDatabase(makeClient(remoteUrl))).rejects.toThrow(
      /cleanup client DATABASE_URL host .* is not an approved local database host/,
    );
  });

  it("aborts when the cleanup client was not created by createPrismaClient", async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error("DATABASE_URL is not set for the test suite");
    }

    const client = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
    openedClients.push(client);

    await expect(assertSafeToCleanDatabase(client)).rejects.toThrow(/createPrismaClient/);
  });

  it("aborts when the live connection is not tickets_test", async () => {
    const devUrl = process.env.DATABASE_URL?.replace("/tickets_test", "/tickets_dev");
    if (!devUrl) {
      throw new Error("DATABASE_URL is not set for the test suite");
    }

    await expect(assertSafeToCleanDatabase(makeClient(devUrl))).rejects.toThrow(/tickets_test/);
  });
});
