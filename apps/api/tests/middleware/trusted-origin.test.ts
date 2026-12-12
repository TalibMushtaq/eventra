import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { disconnectPrisma } from "../../src/prisma.js";
import { resetDatabase } from "../database.js";

const trustedOrigin = "http://localhost:5173";
const credentials = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  password: "correct horse battery",
};

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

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

  return getSessionCookie(login);
}

function expectForbiddenOrigin(response: { status: number; body: unknown }) {
  expect(response.status).toBe(403);
  expect(response.body).toEqual({
    error: { code: "UNTRUSTED_ORIGIN", message: "Request origin is not allowed." },
  });
}

describe("cookie-authenticated mutation origin policy", () => {
  it("allows a mutation with a trusted origin", async () => {
    const app = createApp();
    const cookie = await registerAndLogin(app);

    const response = await request(app)
      .post("/api/auth/logout")
      .set("Cookie", cookie)
      .set("Origin", trustedOrigin);

    expect(response.status).toBe(204);
  });

  it("rejects a missing origin when the session cookie is present", async () => {
    const app = createApp();
    const cookie = await registerAndLogin(app);

    const response = await request(app)
      .post("/api/auth/logout")
      .set("Cookie", cookie);

    expectForbiddenOrigin(response);
    expect((await request(app).get("/api/auth/me").set("Cookie", cookie)).status).toBe(200);
  });

  it("rejects a null origin when the session cookie is present", async () => {
    const app = createApp();
    const cookie = await registerAndLogin(app);

    const response = await request(app)
      .post("/api/auth/logout")
      .set("Cookie", cookie)
      .set("Origin", "null");

    expectForbiddenOrigin(response);
  });

  it("rejects a foreign origin when the session cookie is present", async () => {
    const app = createApp();
    const cookie = await registerAndLogin(app);

    const response = await request(app)
      .post("/api/auth/logout")
      .set("Cookie", cookie)
      .set("Origin", "https://evil.example");

    expectForbiddenOrigin(response);
  });

  it("still allows unauthenticated mutations without an Origin", async () => {
    const response = await request(createApp()).post("/api/auth/register").send(credentials);
    expect(response.status).toBe(201);
  });

  it("still rejects unauthenticated mutations from foreign origins", async () => {
    const response = await request(createApp())
      .post("/api/auth/register")
      .set("Origin", "https://evil.example")
      .send(credentials);

    expectForbiddenOrigin(response);
  });

  it("does not apply the mutation origin policy to GET requests", async () => {
    const app = createApp();
    const cookie = await registerAndLogin(app);

    const response = await request(app).get("/api/auth/me").set("Cookie", cookie);

    expect(response.status).toBe(200);
  });
});
