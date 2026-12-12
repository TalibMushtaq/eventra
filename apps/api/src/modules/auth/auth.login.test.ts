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

  it("returns the same generic 401 for a wrong password and an unknown email", async () => {
    const app = createApp();
    const registration = await registerUser(app);
    expect(registration.status).toBe(201);

    const wrongPassword = await request(app)
      .post("/api/auth/login")
      .send({ email: "ada@example.com", password: "wrong horse battery" });
    const unknownEmail = await request(app)
      .post("/api/auth/login")
      .send({ email: "missing@example.com", password: "wrong horse battery" });

    const expected = {
      error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password." },
    };
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body).toEqual(expected);
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(expected);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it("rate limits repeated login attempts", async () => {
    const app = createApp();
    const attempt = () =>
      request(app)
        .post("/api/auth/login")
        .send({ email: "missing@example.com", password: "wrong horse battery" });

    const first = await attempt();
    const second = await attempt();
    const third = await attempt();
    const fourth = await attempt();

    expect(first.status).toBe(401);
    expect(second.status).toBe(401);
    expect(third.status).toBe(401);
    expect(fourth.status).toBe(429);
    expect(fourth.body).toEqual({
      error: {
        code: "TOO_MANY_REQUESTS",
        message: "Too many login attempts. Try again later.",
      },
    });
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
