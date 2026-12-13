import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma, disconnectPrisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { createSessionFixture } from "../../../../tests/session-fixture.js";
import { createAuthRepository } from "../auth.repository.js";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

describe("auth repository session revocation", () => {
  it("marks the current session revoked", async () => {
    const { session } = await createSessionFixture("USER");
    const revokedAt = new Date();

    await createAuthRepository(prisma).revokeSession(session.id, revokedAt);

    const stored = await prisma.session.findUniqueOrThrow({
      where: { id: session.id },
    });
    expect(stored.revokedAt?.getTime()).toBe(revokedAt.getTime());
  });

  it("treats revoking a session removed by cleanup as a no-op", async () => {
    // The daily cleanup can delete an expired session between authentication
    // and logout; logging out must not turn into a 404.
    await expect(
      createAuthRepository(prisma).revokeSession(randomUUID(), new Date()),
    ).resolves.toBeUndefined();
  });
});
