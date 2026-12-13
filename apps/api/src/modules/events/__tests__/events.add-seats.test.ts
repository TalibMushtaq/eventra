import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../app.js";
import { createPrismaClient, disconnectPrisma, prisma } from "../../../prisma.js";
import {
  expectIndependentConnections,
  holdEventLock,
  waitForBlockedRequests,
} from "../../../../tests/concurrency.js";
import { resetDatabase } from "../../../../tests/database.js";
import { seedBooking } from "../../../../tests/booking-fixture.js";
import { seedEvent } from "../../../../tests/event-fixture.js";
import { createSessionFixture } from "../../../../tests/session-fixture.js";

const POSTGRES_INTEGER_MAX = 2_147_483_647;
const trustedOrigin = "http://localhost:5173";
const HOUR_MS = 60 * 60 * 1000;
const future = (offsetMs: number) => new Date(Date.now() + offsetMs);

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

function addSeats(
  id: string,
  body: unknown,
  token?: string,
  app: ReturnType<typeof createApp> = createApp(),
) {
  const agent = request(app).post(`/api/events/${id}/add-seats`);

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

describe("POST /api/events/:id/add-seats", () => {
  it("increments capacity and availability without disturbing bookings", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(24 * HOUR_MS), {
      capacity: 10,
      seatsAvailable: 4,
    });
    await seedBooking(event.id, { ticketCount: 6 });

    const response = await addSeats(event.id, { seats: 5 }, token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      event: {
        id: event.id,
        eventCode: event.eventCode,
        name: "Spring Gala",
        venue: "Grand Hall",
        category: "Concert",
        startsAt: event.startsAt.toISOString(),
        ticketPriceMinor: 49950,
        capacity: 15,
        seatsAvailable: 9,
        description: null,
        coverImageUrl: null,
        galleryImageUrls: [],
        latitude: null,
        longitude: null,
      },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    // capacity = availability + confirmed seats stays true.
    expect(stored.capacity).toBe(15);
    expect(stored.seatsAvailable).toBe(9);
    expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(1);
  });

  it("makes a sold-out event available again", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS), { capacity: 2, seatsAvailable: 0 });

    const response = await addSeats(event.id, { seats: 3 }, token);
    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({ capacity: 5, seatsAvailable: 3 });

    const listed = await request(createApp())
      .get("/api/events")
      .set("Cookie", `session=${token}`);

    expect(listed.status).toBe(200);
    expect(listed.body.events).toEqual([
      expect.objectContaining({ id: event.id, seatsAvailable: 3 }),
    ]);
  });

  it.each([
    { label: "missing quantity", body: {} },
    { label: "zero seats", body: { seats: 0 } },
    { label: "negative seats", body: { seats: -5 } },
    { label: "fractional seats", body: { seats: 2.5 } },
    { label: "string seats", body: { seats: "5" } },
    { label: "null seats", body: { seats: null } },
    { label: "seats above the integer range", body: { seats: 2_147_483_648 } },
    { label: "inventory fields", body: { seats: 5, capacity: 100 } },
  ])("rejects $label", async ({ body }) => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS), { capacity: 10, seatsAvailable: 10 });

    const response = await addSeats(event.id, body, token);

    expectValidationError(response);

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.capacity).toBe(10);
    expect(stored.seatsAvailable).toBe(10);
  });

  it("rejects an addition that would overflow the integer range", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS), {
      capacity: POSTGRES_INTEGER_MAX - 1,
      seatsAvailable: POSTGRES_INTEGER_MAX - 1,
    });

    const response = await addSeats(event.id, { seats: 2 }, token);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "SEAT_CAPACITY_OVERFLOW",
        message: "Adding those seats would exceed the maximum capacity.",
      },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.capacity).toBe(POSTGRES_INTEGER_MAX - 1);
  });

  it("allows an addition that exactly reaches the integer limit", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS), {
      capacity: POSTGRES_INTEGER_MAX - 1,
      seatsAvailable: POSTGRES_INTEGER_MAX - 1,
    });

    const response = await addSeats(event.id, { seats: 1 }, token);

    expect(response.status).toBe(200);
    expect(response.body.event.capacity).toBe(POSTGRES_INTEGER_MAX);
  });

  it("rejects a malformed event id", async () => {
    const { token } = await createSessionFixture("ADMIN");

    const response = await addSeats("not-a-uuid", { seats: 1 }, token);

    expectValidationError(response);
  });

  it("rejects unauthenticated access", async () => {
    const event = await seedEvent(future(HOUR_MS));

    const response = await addSeats(event.id, { seats: 1 });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Authentication required." },
    });
  });

  it("rejects an ordinary user", async () => {
    const { token } = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS));

    const response = await addSeats(event.id, { seats: 1 }, token);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: { code: "FORBIDDEN", message: "Admin access required." },
    });
  });

  it("returns 404 for a missing event", async () => {
    const { token } = await createSessionFixture("ADMIN");

    const response = await addSeats(
      "00000000-0000-4000-8000-000000000000",
      { seats: 1 },
      token,
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Event not found." },
    });
  });

  it("returns 404 for an archived event", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS), {
      capacity: 10,
      seatsAvailable: 5,
      deletedAt: new Date(),
    });

    const response = await addSeats(event.id, { seats: 1 }, token);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Event not found." },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.capacity).toBe(10);
  });

  it("judges the start instant with the database clock", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS), { capacity: 5, seatsAvailable: 5 });
    // The app clock is two hours ahead; the event is still upcoming in the DB.
    const spy = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 2 * HOUR_MS);

    try {
      const response = await addSeats(event.id, { seats: 1 }, token);

      expect(response.status).toBe(200);
      expect(response.body.event.capacity).toBe(6);
    } finally {
      spy.mockRestore();
    }
  });

  it("rejects an event that has already started", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(-HOUR_MS), { capacity: 10, seatsAvailable: 5 });

    const response = await addSeats(event.id, { seats: 1 }, token);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "EVENT_ALREADY_STARTED",
        message: "Started events cannot accept more seats.",
      },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.capacity).toBe(10);
  });

  it("applies concurrent additions without losing an update", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS), { capacity: 10, seatsAvailable: 10 });
    const firstDb = createPrismaClient();
    const secondDb = createPrismaClient();
    const holder = createPrismaClient();

    try {
      await expectIndependentConnections(firstDb, secondDb);
      const lock = await holdEventLock(holder, event.id);

      try {
        const responses = Promise.all([
          addSeats(event.id, { seats: 3 }, token, createApp({ prisma: firstDb })),
          addSeats(event.id, { seats: 4 }, token, createApp({ prisma: secondDb })),
        ]);

        // Prove both additions are queued on the row, then let them run.
        await waitForBlockedRequests(prisma, lock.holderPid, 2);
        lock.release();

        const settled = await responses;
        expect(settled.map((response) => response.status)).toEqual([200, 200]);

        const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
        expect(stored.capacity).toBe(17);
        expect(stored.seatsAvailable).toBe(17);
      } finally {
        lock.release();
        await lock.transaction.catch(() => undefined);
      }
    } finally {
      await Promise.all([
        firstDb.$disconnect(),
        secondDb.$disconnect(),
        holder.$disconnect(),
      ]);
    }
  });

  it("serializes the overflow check during concurrent additions", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS), {
      capacity: POSTGRES_INTEGER_MAX - 5,
      seatsAvailable: POSTGRES_INTEGER_MAX - 5,
    });
    const firstDb = createPrismaClient();
    const secondDb = createPrismaClient();
    const holder = createPrismaClient();

    try {
      await expectIndependentConnections(firstDb, secondDb);
      const lock = await holdEventLock(holder, event.id);

      try {
        const responses = Promise.all([
          addSeats(event.id, { seats: 4 }, token, createApp({ prisma: firstDb })),
          addSeats(event.id, { seats: 4 }, token, createApp({ prisma: secondDb })),
        ]);

        // Both additions queue on the row; the lock decides which fits.
        await waitForBlockedRequests(prisma, lock.holderPid, 2);
        lock.release();

        const settled = await responses;
        const statuses = settled
          .map((response) => response.status)
          .sort((left, right) => left - right);
        expect(statuses).toEqual([200, 409]);

        const conflict = settled.find((response) => response.status === 409);
        expect(conflict?.body.error.code).toBe("SEAT_CAPACITY_OVERFLOW");

        const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
        expect(stored.capacity).toBe(POSTGRES_INTEGER_MAX - 1);
        expect(stored.seatsAvailable).toBe(POSTGRES_INTEGER_MAX - 1);
      } finally {
        lock.release();
        await lock.transaction.catch(() => undefined);
      }
    } finally {
      await Promise.all([
        firstDb.$disconnect(),
        secondDb.$disconnect(),
        holder.$disconnect(),
      ]);
    }
  });
});
