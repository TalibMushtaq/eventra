import { randomUUID } from "node:crypto";
import type { Role } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { createSessionToken, hashSessionToken } from "../../auth/session-token.js";

const trustedOrigin = "http://localhost:5173";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

const validEvent = {
  eventCode: "EARLY-BIRD-2026",
  name: "Spring Gala",
  venue: "Grand Hall",
  category: "Concert",
  startsAt: "2030-06-01T19:30:00+05:30",
  ticketPriceMinor: 49950,
  capacity: 120,
};

async function createSession(role: Role = "USER") {
  const token = createSessionToken().token;
  const user = await prisma.user.create({
    data: {
      name: "Event Organizer",
      email: `${randomUUID()}@example.com`,
      passwordHash: "unused-hash",
      role,
    },
  });
  await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: hashSessionToken(token),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });

  return { user, token };
}

function postEvent(body: unknown, token?: string) {
  const agent = request(createApp()).post("/api/events");

  if (token) {
    agent.set("Cookie", `session=${token}`);
    // Cookie-bearing mutations must identify a trusted origin.
    agent.set("Origin", trustedOrigin);
  }

  return agent.send(body as object);
}

function expectValidationError(response: { status: number; body: unknown }) {
  expect(response.status).toBe(400);
  expect(response.body).toEqual({
    error: { code: "VALIDATION_ERROR", message: "Invalid request payload." },
  });
}

describe("POST /api/events", () => {
  it("creates an event for an admin and derives availability from capacity", async () => {
    const { token } = await createSession("ADMIN");

    const response = await postEvent(
      {
        ...validEvent,
        eventCode: "  early-bird-2026  ",
        name: "  Spring Gala  ",
      },
      token,
    );

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      event: {
        id: expect.any(String),
        eventCode: "EARLY-BIRD-2026",
        name: "Spring Gala",
        venue: "Grand Hall",
        category: "Concert",
        // The supplied +05:30 offset is preserved as the same instant.
        startsAt: "2030-06-01T14:00:00.000Z",
        ticketPriceMinor: 49950,
        capacity: 120,
        seatsAvailable: 120,
      },
    });

    const stored = await prisma.event.findUnique({
      where: { eventCode: "EARLY-BIRD-2026" },
    });

    expect(stored).not.toBeNull();
    expect(stored?.capacity).toBe(120);
    expect(stored?.seatsAvailable).toBe(120);
    expect(stored?.deletedAt).toBeNull();
    expect(stored?.startsAt.toISOString()).toBe("2030-06-01T14:00:00.000Z");
  });

  it.each([
    { label: "missing fields", body: {} },
    {
      label: "blank event code",
      body: { ...validEvent, eventCode: "   " },
    },
    {
      label: "blank name",
      body: { ...validEvent, name: "   " },
    },
    {
      label: "blank venue",
      body: { ...validEvent, venue: "" },
    },
    {
      label: "blank category",
      body: { ...validEvent, category: "   " },
    },
    {
      label: "naive start time without an offset",
      body: { ...validEvent, startsAt: "2030-06-01T19:30:00" },
    },
    {
      label: "unparsable start time",
      body: { ...validEvent, startsAt: "next saturday" },
    },
    {
      label: "fractional ticket price",
      body: { ...validEvent, ticketPriceMinor: 49950.5 },
    },
    {
      label: "negative ticket price",
      body: { ...validEvent, ticketPriceMinor: -1 },
    },
    {
      label: "ticket price beyond the integer range",
      body: { ...validEvent, ticketPriceMinor: 2_147_483_648 },
    },
    {
      label: "ticket price as a string",
      body: { ...validEvent, ticketPriceMinor: "49950" },
    },
    {
      label: "zero capacity",
      body: { ...validEvent, capacity: 0 },
    },
    {
      label: "negative capacity",
      body: { ...validEvent, capacity: -10 },
    },
    {
      label: "fractional capacity",
      body: { ...validEvent, capacity: 10.5 },
    },
    {
      label: "capacity beyond the integer range",
      body: { ...validEvent, capacity: 2_147_483_648 },
    },
    {
      label: "capacity as a string",
      body: { ...validEvent, capacity: "120" },
    },
  ])("rejects $label", async ({ body }) => {
    const { token } = await createSession("ADMIN");

    const response = await postEvent(body, token);

    expectValidationError(response);
    expect(await prisma.event.count()).toBe(0);
  });

  it.each([
    { label: "seatsAvailable", value: 500 },
    { label: "deletedAt", value: "2030-01-01T00:00:00.000Z" },
  ])("rejects a client-supplied $label", async ({ label, value }) => {
    const { token } = await createSession("ADMIN");

    const response = await postEvent({ ...validEvent, [label]: value }, token);

    expectValidationError(response);
    expect(await prisma.event.count()).toBe(0);
  });

  it("rejects unauthenticated access", async () => {
    const response = await postEvent(validEvent);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Authentication required." },
    });
    expect(await prisma.event.count()).toBe(0);
  });

  it("rejects an ordinary user", async () => {
    const { token } = await createSession("USER");

    const response = await postEvent(validEvent, token);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: { code: "FORBIDDEN", message: "Admin access required." },
    });
    expect(await prisma.event.count()).toBe(0);
  });
});
