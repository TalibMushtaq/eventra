import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createAuthRepository } from "../../src/modules/auth/auth.repository.js";
import { disconnectPrisma, prisma } from "../../src/prisma.js";
import { resetDatabase } from "../database.js";

const repository = createAuthRepository(prisma);
const NOW = new Date("2026-12-13T12:00:00.000Z");

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

async function createSession(createdAt: Date, expiresAt: Date) {
  const user = await prisma.user.create({
    data: {
      name: "Cleanup User",
      email: `${randomUUID()}@example.com`,
      passwordHash: "unused-hash",
    },
  });

  return prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: randomUUID(),
      createdAt,
      expiresAt,
    },
  });
}

describe("expired session cleanup", () => {
  it("deletes expired sessions and preserves active sessions", async () => {
    const expired = await createSession(
      new Date(NOW.getTime() - 2 * 60 * 60 * 1000),
      new Date(NOW.getTime() - 60 * 60 * 1000),
    );
    const active = await createSession(
      new Date(NOW.getTime() - 60 * 60 * 1000),
      new Date(NOW.getTime() + 60 * 60 * 1000),
    );

    const deleted = await repository.deleteExpiredSessions(NOW);

    expect(deleted).toBe(1);
    expect(await prisma.session.findUnique({ where: { id: expired.id } })).toBeNull();
    expect(await prisma.session.findUnique({ where: { id: active.id } })).not.toBeNull();
  });

  it("deletes a session exactly at the expiration boundary", async () => {
    const boundary = await createSession(
      new Date(NOW.getTime() - 60 * 60 * 1000),
      NOW,
    );

    const deleted = await repository.deleteExpiredSessions(NOW);

    expect(deleted).toBe(1);
    expect(await prisma.session.findUnique({ where: { id: boundary.id } })).toBeNull();
  });

  it("preserves sessions that expire after the current time", async () => {
    const active = await createSession(
      new Date(NOW.getTime() - 60 * 60 * 1000),
      new Date(NOW.getTime() + 1),
    );

    const deleted = await repository.deleteExpiredSessions(NOW);

    expect(deleted).toBe(0);
    expect(await prisma.session.findUnique({ where: { id: active.id } })).not.toBeNull();
  });

  it("is safe to run repeatedly", async () => {
    await createSession(
      new Date(NOW.getTime() - 2 * 60 * 60 * 1000),
      new Date(NOW.getTime() - 60 * 60 * 1000),
    );
    const active = await createSession(
      new Date(NOW.getTime() - 60 * 60 * 1000),
      new Date(NOW.getTime() + 60 * 60 * 1000),
    );

    expect(await repository.deleteExpiredSessions(NOW)).toBe(1);
    expect(await repository.deleteExpiredSessions(NOW)).toBe(0);
    expect(await prisma.session.count()).toBe(1);
    expect(await prisma.session.findUnique({ where: { id: active.id } })).not.toBeNull();
  });
});
