import type { User } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { InvalidCredentialsError } from "./auth.errors.js";
import type { AuthRepository } from "./auth.repository.js";
import { createAuthService } from "./auth.service.js";
import type { PasswordHasher } from "./password-hasher.js";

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
): AuthRepository {
  return {
    createUser: vi.fn(),
    findUserByEmail,
  } as unknown as AuthRepository;
}

function createHasher(verifyResult: boolean): PasswordHasher {
  return {
    hash: vi.fn().mockResolvedValue("dummy-hash"),
    verify: vi.fn().mockResolvedValue(verifyResult),
  };
}

describe("AuthService login", () => {
  it("verifies a dummy hash when the email does not exist", async () => {
    const hasher = createHasher(false);
    const service = createAuthService(createRepository(async () => null), hasher);

    await expect(
      service.login({ email: "missing@example.com", password: "wrong password" }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(hasher.hash).toHaveBeenCalledTimes(1);
    expect(hasher.verify).toHaveBeenCalledWith("wrong password", "dummy-hash");
  });

  it("verifies the stored hash for an existing user and returns it", async () => {
    const hasher = createHasher(true);
    const service = createAuthService(createRepository(async () => user), hasher);

    await expect(
      service.login({ email: "ada@example.com", password: "correct password" }),
    ).resolves.toBe(user);

    expect(hasher.verify).toHaveBeenCalledWith("correct password", "real-hash");
  });

  it("rejects an existing user with the wrong password", async () => {
    const hasher = createHasher(false);
    const service = createAuthService(createRepository(async () => user), hasher);

    await expect(
      service.login({ email: "ada@example.com", password: "wrong password" }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
  });
});
