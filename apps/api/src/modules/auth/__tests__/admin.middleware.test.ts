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
import { requireAdmin } from "../admin.middleware.js";
import { createSessionToken, hashSessionToken } from "../session-token.js";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

function createAdminApp(): Express {
  const authService = createAuthService(createAuthRepository(prisma), {
    hash: async () => "unused-dummy-hash",
    verify: async () => false,
  });
  const app = express();

  app.get(
    "/admin-only",
    createAuthenticationMiddleware(authService),
    requireAdmin,
    (req, res) => {
      res.json({ auth: req.auth });
    },
  );
  app.use(errorHandler);

  return app;
}

async function createSession(role: Role = "USER") {
  const token = createSessionToken().token;
  const user = await prisma.user.create({
    data: {
      name: "Ada Lovelace",
      email: `${randomUUID()}@example.com`,
      passwordHash: "unused-hash",
      role,
    },
  });
  const session = await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: hashSessionToken(token),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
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

function expectForbidden(response: { status: number; body: unknown }) {
  expect(response.status).toBe(403);
  expect(response.body).toEqual({
    error: { code: "FORBIDDEN", message: "Admin access required." },
  });
}

describe("admin authorization middleware", () => {
  it("returns 401 for unauthenticated access", async () => {
    const response = await request(createAdminApp()).get("/admin-only");
    expectUnauthenticated(response);
  });

  it("returns 403 for an ordinary user", async () => {
    const { token } = await createSession("USER");

    const response = await request(createAdminApp())
      .get("/admin-only")
      .set("Cookie", `session=${token}`);

    expectForbidden(response);
  });

  it("allows an admin and exposes the current auth context", async () => {
    const { user, session, token } = await createSession("ADMIN");

    const response = await request(createAdminApp())
      .get("/admin-only")
      .set("Cookie", `session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      auth: { userId: user.id, role: "ADMIN", sessionId: session.id },
    });
  });

  it("applies a role demotion on the next request without a new login", async () => {
    const { user, token } = await createSession("ADMIN");
    const app = createAdminApp();

    const before = await request(app)
      .get("/admin-only")
      .set("Cookie", `session=${token}`);
    expect(before.status).toBe(200);

    await prisma.user.update({
      where: { id: user.id },
      data: { role: "USER" },
    });

    const after = await request(app)
      .get("/admin-only")
      .set("Cookie", `session=${token}`);
    expectForbidden(after);
  });
});
