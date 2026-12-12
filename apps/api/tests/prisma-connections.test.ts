import { describe, expect, it } from "vitest";
import { connectPrisma, createPrismaClient, disconnectPrisma } from "../src/prisma.js";

describe("Prisma client connections", () => {
  it("connects and disconnects an explicitly managed client", async () => {
    const client = createPrismaClient();

    try {
      await expect(connectPrisma(client)).resolves.toBeUndefined();
      await expect(client.$queryRaw`SELECT 1`).resolves.toBeDefined();
    } finally {
      await expect(disconnectPrisma(client)).resolves.toBeUndefined();
    }
  });

  it("gives race tests independent connections", async () => {
    const first = createPrismaClient();
    const second = createPrismaClient();

    try {
      const [firstRow] = await first.$queryRaw<Array<{ pid: number }>>`
        SELECT pg_backend_pid() AS pid
      `;
      const [secondRow] = await second.$queryRaw<Array<{ pid: number }>>`
        SELECT pg_backend_pid() AS pid
      `;

      expect(firstRow?.pid).toBeTypeOf("number");
      expect(secondRow?.pid).toBeTypeOf("number");
      // Different backend PIDs prove the queries did not share one connection.
      expect(firstRow?.pid).not.toBe(secondRow?.pid);
    } finally {
      await Promise.all([first.$disconnect(), second.$disconnect()]);
    }
  });
});
