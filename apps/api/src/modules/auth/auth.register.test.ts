import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { disconnectPrisma, prisma } from "../../prisma.js";
import { resetDatabase } from "../../test/database.js";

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
  });
});
