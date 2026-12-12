import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { disconnectPrisma } from "../../prisma.js";
import { resetDatabase } from "../../test/database.js";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

async function registerUser(app: ReturnType<typeof createApp>) {
  return request(app).post("/api/auth/register").send({
    name: "Ada Lovelace",
    email: "ada@example.com",
    password: "correct horse battery",
  });
}

describe("POST /api/auth/login", () => {
  it("authenticates a canonical email and returns a public user without a session", async () => {
    const app = createApp();
    const registration = await registerUser(app);
    expect(registration.status).toBe(201);

    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "  ADA@Example.COM ", password: "correct horse battery" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      user: {
        id: expect.any(String),
        name: "Ada Lovelace",
        email: "ada@example.com",
        role: "USER",
        createdAt: expect.any(String),
      },
    });
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("rejects an invalid login body with the standard validation envelope", async () => {
    const response = await request(createApp())
      .post("/api/auth/login")
      .send({ email: "not-an-email", password: "short" });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request payload." },
    });
  });
});
