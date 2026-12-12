import { randomUUID } from "node:crypto";
import type { Role } from "@prisma/client";
import { createSessionToken, hashSessionToken } from "../src/modules/auth/session-token.js";
import { prisma } from "../src/prisma.js";

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Create a user with a real database session and return its raw cookie token.
 *
 * Route and middleware tests need an authenticated actor without driving
 * register/login first. The session row is real, so the authentication
 * middleware still hashes the token and checks expiry and revocation.
 */
export async function createSessionFixture(role: Role = "USER") {
  const token = createSessionToken().token;
  const user = await prisma.user.create({
    data: {
      name: "Ada Lovelace",
      // A unique email keeps fixtures independent inside one test.
      email: `${randomUUID()}@example.com`,
      passwordHash: "unused-hash",
      role,
    },
  });
  const session = await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: hashSessionToken(token),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    },
  });

  return { user, session, token };
}
