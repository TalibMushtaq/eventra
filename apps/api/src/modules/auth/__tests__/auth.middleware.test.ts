import { randomUUID } from "node:crypto";
import type { Role } from "@prisma/client";
import express, { type Express } from "express";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { errorHandler } from "../../../errors/error-handler.js";
import { disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { createAuthenticationMiddleware } from "../auth.middleware.js";
import { createAuthRepository } from "../auth.repository.js";
import { createAuthService } from "../auth.service.js";
import { createSessionToken, hashSessionToken } from "../session-token.js";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

function createProtectedApp(): Express {
  const authService = createAuthService(createAuthRepository(prisma), {
    hash: async () => "unused-dummy-hash",
    verify: async () => false,
  });
  const app = express();

  app.get("/protected", createAuthenticationMiddleware(authService), (req, res) => {
    res.json({ auth: req.auth });
  });
  app.use(errorHandler);

  return app;
}

interface SessionOptions {
  role?: Role;
  createdAt?: Date;
  expiresAt?: Date;
  revokedAt?: Date | null;
  token?: string;
}

async function createUserSession(options: SessionOptions = {}) {
  const token = options.token ?? createSessionToken().token;
  const user = await prisma.user.create({
    data: {
      name: "Ada Lovelace",
      email: `${randomUUID()}@example.com`,
      passwordHash: "unused-hash",
      role: options.role ?? "USER",
    },
  });
  const session = await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: hashSessionToken(token),
      ...(options.createdAt ? { createdAt: options.createdAt } : {}),
      expiresAt: options.expiresAt ?? new Date(Date.now() + 24 * 60 * 60 * 1000),
      revokedAt: options.revokedAt ?? null,
    },
  });

  return { user, session, token };
}

function expectUnauthenticated(response: { status: number; body: unknown }) {
  expect(response.status).toBe(401);
  expect(response.body).toEqual({
    error: { code: "UNAUTHENTICATED", message: "Authentication required." },
  });
}

describe("authentication middleware", () => {
  it("authenticates a valid session cookie and attaches the typed context", async () => {
    const { user, session, token } = await createUserSession();

    const response = await request(createProtectedApp())
      .get("/protected")
      .set("Cookie", `session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      auth: { userId: user.id, role: "USER", sessionId: session.id },
    });
  });

  it("reads the current role from the database on every request", async () => {
    const { user, token } = await createUserSession();
    await prisma.user.update({
      where: { id: user.id },
      data: { role: "ADMIN" },
    });

    const response = await request(createProtectedApp())
      .get("/protected")
      .set("Cookie", `session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body.auth.role).toBe("ADMIN");
  });

  it("rejects a missing session cookie", async () => {
    const response = await request(createProtectedApp()).get("/protected");
    expectUnauthenticated(response);
  });

  it("rejects a malformed session token", async () => {
    const response = await request(createProtectedApp())
      .get("/protected")
      .set("Cookie", "session=not-a-valid-token");
    expectUnauthenticated(response);
  });

  it("rejects a valid-format token with no session", async () => {
    const token = createSessionToken().token;

    const response = await request(createProtectedApp())
      .get("/protected")
      .set("Cookie", `session=${token}`);

    expectUnauthenticated(response);
  });

  it("rejects an expired session", async () => {
    const { token } = await createUserSession({
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      expiresAt: new Date(Date.now() - 60 * 60 * 1000),
    });

    const response = await request(createProtectedApp())
      .get("/protected")
      .set("Cookie", `session=${token}`);

    expectUnauthenticated(response);
  });

  it("rejects a revoked session", async () => {
    const { token } = await createUserSession({ revokedAt: new Date() });

    const response = await request(createProtectedApp())
      .get("/protected")
      .set("Cookie", `session=${token}`);

    expectUnauthenticated(response);
  });
});
