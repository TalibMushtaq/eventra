import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../app.js";
import { disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

describe("POST /api/auth/register", () => {
  it("registers a user and returns a public profile", async () => {
    const response = await request(createApp())
      .post("/api/auth/register")
      .send({
        name: "  Ada Lovelace  ",
        email: "  Ada@Example.COM ",
        password: "correct horse battery",
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: {
        id: expect.any(String),
        name: "Ada Lovelace",
        email: "ada@example.com",
        role: "USER",
        createdAt: expect.any(String),
      },
    });

    const stored = await prisma.user.findUnique({ where: { email: "ada@example.com" } });
    expect(stored).not.toBeNull();
    expect(stored?.name).toBe("Ada Lovelace");
    expect(stored?.role).toBe("USER");
    expect(stored?.passwordHash).toBeTruthy();
    expect(stored?.passwordHash).not.toBe("correct horse battery");
    expect(stored?.passwordHash.startsWith("$argon2id$")).toBe(true);
  });

  it("enforces the password length bounds", async () => {
    const short = await request(createApp())
      .post("/api/auth/register")
      .send({
        name: "Short Password",
        email: "short@example.com",
        password: "1234567",
      });

    expect(short.status).toBe(400);
    expect(short.body.error.code).toBe("VALIDATION_ERROR");

    const long = await request(createApp())
      .post("/api/auth/register")
      .send({
        name: "Long Password",
        email: "long@example.com",
        password: "a".repeat(129),
      });

    expect(long.status).toBe(400);

    const maximum = await request(createApp())
      .post("/api/auth/register")
      .send({
        name: "Maximum Password",
        email: "maximum@example.com",
        password: "a".repeat(128),
      });

    expect(maximum.status).toBe(201);
    expect(await prisma.user.count()).toBe(1);
  });

  it.each([
    { label: "missing fields", body: {} },
    {
      label: "blank name",
      body: { name: "   ", email: "ada@example.com", password: "correct horse battery" },
    },
    {
      label: "invalid email",
      body: { name: "Ada", email: "not-an-email", password: "correct horse battery" },
    },
    { label: "array body", body: [] },
  ])("rejects $label with the standard validation envelope", async ({ body }) => {
    const response = await request(createApp()).post("/api/auth/register").send(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request payload." },
    });
  });

  it("sanitizes unexpected registration failures", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const createSpy = vi
      .spyOn(prisma.user, "create")
      .mockRejectedValueOnce(new Error("secret database detail"));

    try {
      const response = await request(createApp())
        .post("/api/auth/register")
        .send({
          name: "Ada Lovelace",
          email: "ada@example.com",
          password: "correct horse battery",
        });

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        error: { code: "INTERNAL_SERVER_ERROR", message: "Internal server error." },
      });
      expect(JSON.stringify(response.body)).not.toContain("secret");

      const logged = consoleError.mock.calls.flat().map(String).join(" ");
      expect(logged).not.toContain("secret database detail");
      expect(consoleError).toHaveBeenCalled();
    } finally {
      createSpy.mockRestore();
      consoleError.mockRestore();
    }
  });

  it("rejects a duplicate canonical email with a conflict", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const consoleLog = vi.spyOn(console, "log").mockImplementation(() => {});
    const registration = {
      name: "Ada Lovelace",
      email: "ada@example.com",
      password: "correct horse battery",
    };

    try {
      const first = await request(createApp()).post("/api/auth/register").send(registration);
      expect(first.status).toBe(201);

      const duplicate = await request(createApp())
        .post("/api/auth/register")
        .send({ ...registration, email: "  ADA@Example.COM " });

      expect(duplicate.status).toBe(409);
      expect(duplicate.body).toEqual({
        error: {
          code: "EMAIL_IN_USE",
          message: expect.any(String),
        },
      });

      const stored = await prisma.user.count({ where: { email: "ada@example.com" } });
      expect(stored).toBe(1);
      expect(consoleError).not.toHaveBeenCalled();
      expect(consoleLog).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
      consoleLog.mockRestore();
    }
  });

  it("rejects an attempted admin signup", async () => {
    const response = await request(createApp())
      .post("/api/auth/register")
      .send({
        name: "Mallory",
        email: "mallory@example.com",
        password: "correct horse battery",
        role: "ADMIN",
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: expect.any(String),
      },
    });

    const stored = await prisma.user.findUnique({ where: { email: "mallory@example.com" } });
    expect(stored).toBeNull();
  });
});
