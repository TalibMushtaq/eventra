import { Prisma, type PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createArgon2PasswordHasher } from "../../src/modules/auth/argon2-password-hasher.js";
import { disconnectPrisma, prisma } from "../../src/prisma.js";
import { resetDatabase } from "../database.js";
import {
  AdminSeedCollisionError,
  formatAdminSeedResult,
  parseAdminSeedEnv,
  seedAdmin,
} from "../../src/seed/admin-seed.js";

const passwordHasher = createArgon2PasswordHasher({
  ARGON2_MEMORY_KIB: 4096,
  ARGON2_TIME_COST: 1,
  ARGON2_PARALLELISM: 1,
});

const validEnv = {
  ADMIN_EMAIL: " Admin@Example.COM ",
  ADMIN_PASSWORD: "correct horse battery",
};

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

describe("admin seed", () => {
  it("creates an admin with a canonical email and Argon2id hash", async () => {
    const input = parseAdminSeedEnv(validEnv);

    const result = await seedAdmin({ db: prisma, passwordHasher }, input);

    expect(result.status).toBe("created");

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@example.com" },
    });
    expect(user.role).toBe("ADMIN");
    expect(user.name).toBe("Admin");
    expect(user.passwordHash.startsWith("$argon2id$")).toBe(true);
    await expect(
      passwordHasher.verify("correct horse battery", user.passwordHash),
    ).resolves.toBe(true);

    expect(formatAdminSeedResult(result, input.ADMIN_EMAIL)).not.toMatch(
      /password|hash|\$argon2/i,
    );
  });

  it("leaves an existing admin unchanged on repeated runs", async () => {
    const input = parseAdminSeedEnv(validEnv);
    const first = await seedAdmin({ db: prisma, passwordHasher }, input);
    const before = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@example.com" },
    });

    const second = await seedAdmin({ db: prisma, passwordHasher }, input);
    const after = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@example.com" },
    });

    expect(first.status).toBe("created");
    expect(second.status).toBe("unchanged");
    expect(after.id).toBe(before.id);
    expect(after.passwordHash).toBe(before.passwordHash);
    expect(after.name).toBe(before.name);
    expect(await prisma.user.count()).toBe(1);
  });

  it("handles concurrent first-time seeding without a unique violation", async () => {
    const input = parseAdminSeedEnv(validEnv);
    let arrived = 0;
    let releaseBarrier: (() => void) | undefined;
    const barrier = new Promise<void>((resolve) => {
      releaseBarrier = resolve;
    });

    const racyDb = {
      user: {
        async findUnique(args: Prisma.UserFindUniqueArgs) {
          const result = await prisma.user.findUnique(args);
          arrived += 1;
          if (arrived === 2) {
            releaseBarrier?.();
          }
          if (arrived <= 2) {
            await barrier;
          }
          return result;
        },
        async create(args: Prisma.UserCreateArgs) {
          return prisma.user.create(args);
        },
      },
    } as unknown as PrismaClient;

    const results = await Promise.all([
      seedAdmin({ db: racyDb, passwordHasher }, input),
      seedAdmin({ db: racyDb, passwordHasher }, input),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([
      "created",
      "unchanged",
    ]);

    const users = await prisma.user.findMany({
      where: { email: "admin@example.com" },
    });
    expect(users).toHaveLength(1);
    expect(users[0]?.role).toBe("ADMIN");
    const unchanged = results.find((result) => result.status === "unchanged");
    expect(unchanged).toMatchObject({ userId: users[0]?.id });
  });

  it("rejects a raced ordinary-user collision without promoting", async () => {
    const input = parseAdminSeedEnv(validEnv);
    let lookups = 0;
    const existingUser = { id: "existing-user-id", role: "USER" };
    const racingDb = {
      user: {
        async findUnique() {
          lookups += 1;
          return lookups === 1 ? null : (existingUser as never);
        },
        async create() {
          throw new Prisma.PrismaClientKnownRequestError("unique constraint", {
            code: "P2002",
            clientVersion: "6.19.3",
          });
        },
      },
    } as unknown as PrismaClient;

    await expect(
      seedAdmin({ db: racingDb, passwordHasher }, input),
    ).rejects.toBeInstanceOf(AdminSeedCollisionError);
    expect(lookups).toBe(2);
  });

  it.each([
    { label: "missing values", env: {}, field: "ADMIN_EMAIL" },
    {
      label: "invalid email",
      env: { ...validEnv, ADMIN_EMAIL: "not-an-email" },
      field: "ADMIN_EMAIL",
    },
    {
      label: "short password",
      env: { ...validEnv, ADMIN_PASSWORD: "short" },
      field: "ADMIN_PASSWORD",
    },
    {
      label: "long password",
      env: { ...validEnv, ADMIN_PASSWORD: "x".repeat(129) },
      field: "ADMIN_PASSWORD",
    },
  ])("rejects $label", ({ env, field }) => {
    expect(() => parseAdminSeedEnv(env)).toThrow(new RegExp(field));
  });

  it("rejects a collision with an ordinary user", async () => {
    const input = parseAdminSeedEnv(validEnv);
    await prisma.user.create({
      data: {
        name: "Existing User",
        email: "admin@example.com",
        passwordHash: "existing-hash",
        role: "USER",
      },
    });

    await expect(
      seedAdmin({ db: prisma, passwordHasher }, input),
    ).rejects.toBeInstanceOf(AdminSeedCollisionError);

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@example.com" },
    });
    expect(user.role).toBe("USER");
    expect(user.passwordHash).toBe("existing-hash");
    expect(await prisma.user.count()).toBe(1);
  });
});
