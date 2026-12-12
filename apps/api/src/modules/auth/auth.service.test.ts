import { createHash } from "node:crypto";
import type { User } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { InvalidCredentialsError } from "./auth.errors.js";
import type { AuthRepository } from "./auth.repository.js";
import { createAuthService } from "./auth.service.js";
import type { PasswordHasher } from "./password-hasher.js";

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const CLOCK_TOLERANCE_MS = 5_000;

interface CapturedSession {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

const user: User = {
  id: "00000000-0000-0000-0000-000000000001",
  name: "Ada Lovelace",
  email: "ada@example.com",
  passwordHash: "real-hash",
  role: "USER",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
};

function createRepository(
  findUserByEmail: AuthRepository["findUserByEmail"],
  sessions: CapturedSession[] = [],
): AuthRepository {
  return {
    createUser: vi.fn(),
    findUserByEmail,
    createSession: vi.fn(async (data: CapturedSession) => {
      sessions.push(data);
    }),
  } as unknown as AuthRepository;
}

function createHasher(verifyResult: boolean): PasswordHasher {
  return {
    hash: vi.fn().mockResolvedValue("dummy-hash"),
    verify: vi.fn().mockResolvedValue(verifyResult),
  };
}

describe("AuthService login", () => {
  it("verifies a dummy hash and creates no session when the email does not exist", async () => {
    const sessions: CapturedSession[] = [];
    const hasher = createHasher(false);
    const service = createAuthService(createRepository(async () => null, sessions), hasher);

    await expect(
      service.login({ email: "missing@example.com", password: "wrong password" }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(hasher.hash).toHaveBeenCalledTimes(1);
    expect(hasher.verify).toHaveBeenCalledWith("wrong password", "dummy-hash");
    expect(sessions).toHaveLength(0);
  });

  it("creates a unique digest-only session with a 24-hour expiry for each login", async () => {
    const sessions: CapturedSession[] = [];
    const hasher = createHasher(true);
    const service = createAuthService(createRepository(async () => user, sessions), hasher);
    const before = Date.now();

    const first = (await service.login({
      email: user.email,
      password: "correct password",
    })) as unknown as { user: User; token: string };
    const second = (await service.login({
      email: user.email,
      password: "correct password",
    })) as unknown as { user: User; token: string };
    const after = Date.now();

    expect(first.user).toBe(user);
    expect(second.user).toBe(user);
    expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first.token).not.toBe(second.token);
    expect(sessions).toHaveLength(2);

    sessions.forEach((session, index) => {
      const token = index === 0 ? first.token : second.token;

      expect(session.userId).toBe(user.id);
      expect(session.tokenHash).toMatch(/^[a-f0-9]{64}$/);
      expect(session.tokenHash).not.toBe(token);
      expect(session.tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
      expect(session.expiresAt.getTime()).toBeGreaterThanOrEqual(
        before + SESSION_TTL_MS - CLOCK_TOLERANCE_MS,
      );
      expect(session.expiresAt.getTime()).toBeLessThanOrEqual(
        after + SESSION_TTL_MS + CLOCK_TOLERANCE_MS,
      );
    });
  });

  it("creates no session when an existing user supplies the wrong password", async () => {
    const sessions: CapturedSession[] = [];
    const hasher = createHasher(false);
    const service = createAuthService(createRepository(async () => user, sessions), hasher);

    await expect(
      service.login({ email: user.email, password: "wrong password" }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(sessions).toHaveLength(0);
  });
});
