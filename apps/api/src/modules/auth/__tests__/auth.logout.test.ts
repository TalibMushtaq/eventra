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

const credentials = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  password: "correct horse battery",
};
const trustedOrigin = "http://localhost:5173";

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

async function registerUser(app: ReturnType<typeof createApp>) {
  const response = await request(app).post("/api/auth/register").send(credentials);
  expect(response.status).toBe(201);
}

async function loginUser(app: ReturnType<typeof createApp>) {
  const response = await request(app)
    .post("/api/auth/login")
    .send({ email: credentials.email, password: credentials.password });
  expect(response.status).toBe(200);
  return getSessionCookie(response);
}

function expectUnauthenticated(response: { status: number; body: unknown }) {
  expect(response.status).toBe(401);
  expect(response.body).toEqual({
    error: { code: "UNAUTHENTICATED", message: "Authentication required." },
  });
}

describe("POST /api/auth/logout", () => {
  it("revokes the current session, clears the cookie, and invalidates the copied token", async () => {
    const app = createApp();
    await registerUser(app);
    const cookie = await loginUser(app);

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: credentials.email },
    });
    const sessions = await prisma.session.findMany({ where: { userId: user.id } });
    const session = sessions[0];
    if (!session) {
      throw new Error("Expected a session");
    }

    const logout = await request(app)
      .post("/api/auth/logout")
      .set("Cookie", cookie)
      .set("Origin", trustedOrigin);

    expect(logout.status).toBe(204);
    expect(logout.text).toBe("");

    const revoked = await prisma.session.findUniqueOrThrow({
      where: { id: session.id },
    });
    expect(revoked.revokedAt).not.toBeNull();

    const clearedCookie = getSessionCookie(logout);
    expect(clearedCookie).toContain("session=;");
    expect(clearedCookie).toContain("Path=/");
    expect(clearedCookie).toContain("HttpOnly");
    expect(clearedCookie).toContain("SameSite=Lax");
    expect(clearedCookie).toContain("Expires=Thu, 01 Jan 1970");
    expect(clearedCookie).not.toContain("Secure");

    const me = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expectUnauthenticated(me);
  });

  it("keeps another device signed in with independent cookie jars", async () => {
    const app = createApp();
    await registerUser(app);
    const firstDevice = request.agent(app);
    const secondDevice = request.agent(app);

    const firstLogin = await firstDevice
      .post("/api/auth/login")
      .send({ email: credentials.email, password: credentials.password });
    const secondLogin = await secondDevice
      .post("/api/auth/login")
      .send({ email: credentials.email, password: credentials.password });
    expect(firstLogin.status).toBe(200);
    expect(secondLogin.status).toBe(200);

    const logout = await firstDevice
      .post("/api/auth/logout")
      .set("Origin", trustedOrigin);
    expect(logout.status).toBe(204);

    expectUnauthenticated(await firstDevice.get("/api/auth/me"));

    const secondMe = await secondDevice.get("/api/auth/me");
    expect(secondMe.status).toBe(200);
    expect(secondMe.body.user.email).toBe(credentials.email);

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: credentials.email },
    });
    const sessions = await prisma.session.findMany({ where: { userId: user.id } });
    expect(sessions.filter((item) => item.revokedAt !== null)).toHaveLength(1);
  });

  it("rejects logout without a session", async () => {
    const response = await request(createApp()).post("/api/auth/logout");

    expectUnauthenticated(response);
    expect(response.headers["set-cookie"]).toBeUndefined();
  });
});
