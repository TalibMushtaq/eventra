import { createHash } from "node:crypto";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";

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

function getSessionCookie(response: { headers: Record<string, unknown> }): string {
  const setCookie = response.headers["set-cookie"];
  const cookies = Array.isArray(setCookie)
    ? setCookie
    : typeof setCookie === "string"
      ? [setCookie]
      : [];
  const cookie = cookies.find((value) => value.startsWith("session="));
  if (!cookie) {
    throw new Error("Expected a session cookie");
  }
  return cookie;
}

function cookieToken(cookie: string): string {
  return cookie.slice("session=".length).split(";")[0] ?? "";
}

function cookieExpiry(cookie: string): number {
  const value = /Expires=([^;]+)/.exec(cookie)?.[1];
  if (!value) {
    throw new Error("Expected an Expires attribute");
  }
  return Date.parse(value);
}

describe("POST /api/auth/login", () => {
  it("sets a host-only session cookie and returns only the public user", async () => {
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
    expect(JSON.stringify(response.body)).not.toMatch(/token|hash/i);

    const cookie = getSessionCookie(response);
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).not.toContain("Domain=");
    expect(cookie).not.toContain("Secure");
    expect(cookieToken(cookie)).toMatch(/^[A-Za-z0-9_-]{43}$/);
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
    expect(wrongPassword.headers["set-cookie"]).toBeUndefined();
    expect(unknownEmail.headers["set-cookie"]).toBeUndefined();
    expect(await prisma.session.count()).toBe(0);
  });

  it("persists a digest-only session with a 24-hour expiry for each successful login", async () => {
    const app = createApp();
    const registration = await registerUser(app);
    expect(registration.status).toBe(201);

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: "ada@example.com" },
    });
    const before = Date.now();
    const first = await request(app)
      .post("/api/auth/login")
      .send({ email: "ada@example.com", password: "correct horse battery" });
    const second = await request(app)
      .post("/api/auth/login")
      .send({ email: "ada@example.com", password: "correct horse battery" });
    const after = Date.now();

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    const firstCookie = getSessionCookie(first);
    const secondCookie = getSessionCookie(second);
    const firstToken = cookieToken(firstCookie);
    const secondToken = cookieToken(secondCookie);

    expect(firstToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(secondToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(firstToken).not.toBe(secondToken);

    const sessions = await prisma.session.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
    });
    expect(sessions).toHaveLength(2);

    const cookieDigests = [firstToken, secondToken].map((token) =>
      createHash("sha256").update(token).digest("hex"),
    );
    expect(new Set(sessions.map((session) => session.tokenHash))).toEqual(
      new Set(cookieDigests),
    );

    const cookies = [firstCookie, secondCookie];
    sessions.forEach((session, index) => {
      const cookie = cookies[index];
      if (!cookie) {
        throw new Error("Expected a session cookie");
      }

      expect(session.tokenHash).toMatch(/^[a-f0-9]{64}$/);
      expect(session.revokedAt).toBeNull();
      expect(session.expiresAt.getTime()).toBeGreaterThanOrEqual(
        before + 24 * 60 * 60 * 1000 - 5_000,
      );
      expect(session.expiresAt.getTime()).toBeLessThanOrEqual(
        after + 24 * 60 * 60 * 1000 + 5_000,
      );
      expect(Math.abs(cookieExpiry(cookie) - session.expiresAt.getTime())).toBeLessThanOrEqual(
        1_000,
      );
    });

    expect(JSON.stringify(first.body)).not.toMatch(/token|hash/i);
    expect(JSON.stringify(second.body)).not.toMatch(/token|hash/i);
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
