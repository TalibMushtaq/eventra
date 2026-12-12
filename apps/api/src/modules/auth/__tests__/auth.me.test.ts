import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { createSessionToken } from "../session-token.js";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

const credentials = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  password: "correct horse battery",
};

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

async function registerAndLogin(app: ReturnType<typeof createApp>) {
  const registration = await request(app).post("/api/auth/register").send(credentials);
  expect(registration.status).toBe(201);

  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: credentials.email, password: credentials.password });
  expect(login.status).toBe(200);

  const user = await prisma.user.findUniqueOrThrow({ where: { email: credentials.email } });
  const session = await prisma.session.findFirstOrThrow({ where: { userId: user.id } });

  return { user, session, cookie: getSessionCookie(login) };
}

function expectUnauthenticated(response: { status: number; body: unknown }) {
  expect(response.status).toBe(401);
  expect(response.body).toEqual({
    error: { code: "UNAUTHENTICATED", message: "Authentication required." },
  });
}

describe("GET /api/auth/me", () => {
  it("restores the current public user from a valid session", async () => {
    const app = createApp();
    const { user, cookie } = await registerAndLogin(app);

    const response = await request(app).get("/api/auth/me").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      user: {
        id: user.id,
        name: "Ada Lovelace",
        email: "ada@example.com",
        role: "USER",
        createdAt: expect.any(String),
      },
    });
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|token|hash/i);
  });

  it("returns the current role after a database change without a new login", async () => {
    const app = createApp();
    const { user, cookie } = await registerAndLogin(app);

    await prisma.user.update({
      where: { id: user.id },
      data: { role: "ADMIN" },
    });

    const response = await request(app).get("/api/auth/me").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body.user.role).toBe("ADMIN");
  });

  it("rejects a missing session", async () => {
    const response = await request(createApp()).get("/api/auth/me");
    expectUnauthenticated(response);
  });

  it("rejects an invalid session token", async () => {
    const token = createSessionToken().token;

    const response = await request(createApp())
      .get("/api/auth/me")
      .set("Cookie", `session=${token}`);

    expectUnauthenticated(response);
  });

  it("rejects an expired session", async () => {
    const app = createApp();
    const { session, cookie } = await registerAndLogin(app);

    await prisma.session.update({
      where: { id: session.id },
      data: {
        createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        expiresAt: new Date(Date.now() - 60 * 60 * 1000),
      },
    });

    const response = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expectUnauthenticated(response);
  });

  it("rejects a revoked session", async () => {
    const app = createApp();
    const { session, cookie } = await registerAndLogin(app);

    await prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    const response = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expectUnauthenticated(response);
  });
});
