import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../app.js";
import { createPrismaClient, disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { seedBooking } from "../../../../tests/booking-fixture.js";
import { holdEventLock, waitForBlockedRequests } from "../../../../tests/concurrency.js";
import { seedEvent } from "../../../../tests/event-fixture.js";
import { createSessionFixture } from "../../../../tests/session-fixture.js";

const trustedOrigin = "http://localhost:5173";
const HOUR_MS = 60 * 60 * 1000;
const future = (offsetMs: number) => new Date(Date.now() + offsetMs);

const editable = {
  eventCode: "SPRING-GALA-2026",
  name: "Spring Gala",
  venue: "Grand Hall",
  category: "Concert",
  startsAt: "2030-06-01T19:30:00+05:30",
  ticketPriceMinor: 49950,
};

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

function putEvent(
  id: string,
  body: unknown,
  token?: string,
  app: ReturnType<typeof createApp> = createApp(),
) {
  const agent = request(app).put(`/api/events/${id}`);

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

describe("PUT /api/events/:id", () => {
  it("updates editable fields and preserves inventory", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(24 * HOUR_MS), {
      capacity: 50,
      seatsAvailable: 37,
    });

    const response = await putEvent(
      event.id,
      { ...editable, eventCode: "autumn-gala", name: "  Autumn Gala  " },
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      event: {
        id: event.id,
        eventCode: "AUTUMN-GALA",
        name: "Autumn Gala",
        venue: "Grand Hall",
        category: "Concert",
        startsAt: "2030-06-01T14:00:00.000Z",
        ticketPriceMinor: 49950,
        capacity: 50,
        seatsAvailable: 37,
        description: null,
        coverImageUrl: null,
        galleryImageUrls: [],
        latitude: null,
        longitude: null,
      },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.capacity).toBe(50);
    expect(stored.seatsAvailable).toBe(37);
    expect(stored.name).toBe("Autumn Gala");
    expect(stored.startsAt.toISOString()).toBe("2030-06-01T14:00:00.000Z");
  });

  it("allows an event to keep its own code", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS), { eventCode: "OWN-CODE" });

    const response = await putEvent(
      event.id,
      { ...editable, eventCode: "OWN-CODE", name: "Renamed Gala" },
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body.event.eventCode).toBe("OWN-CODE");
    expect(await prisma.event.count()).toBe(1);
  });

  it("rejects another event's code", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const first = await seedEvent(future(HOUR_MS), { eventCode: "FIRST-EVENT" });
    await seedEvent(future(HOUR_MS), { eventCode: "SECOND-EVENT" });

    const response = await putEvent(
      first.id,
      { ...editable, eventCode: "second-event" },
      token,
    );

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "EVENT_CODE_IN_USE",
        message: "That event code is already in use.",
      },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: first.id } });
    expect(stored.eventCode).toBe("FIRST-EVENT");
  });

  it.each([{ field: "capacity", value: 500 }, { field: "seatsAvailable", value: 500 }])(
    "rejects a client-supplied $field",
    async ({ field, value }) => {
      const { token } = await createSessionFixture("ADMIN");
      const event = await seedEvent(future(HOUR_MS), {
        capacity: 20,
        seatsAvailable: 12,
      });

      const response = await putEvent(
        event.id,
        { ...editable, [field]: value },
        token,
      );

      expectValidationError(response);

      const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(stored.capacity).toBe(20);
      expect(stored.seatsAvailable).toBe(12);
    },
  );

  it.each([
    { label: "missing fields", body: {} },
    { label: "blank name", body: { ...editable, name: "   " } },
    { label: "blank venue", body: { ...editable, venue: "" } },
    { label: "blank category", body: { ...editable, category: "   " } },
    { label: "blank event code", body: { ...editable, eventCode: "   " } },
    {
      label: "naive start time",
      body: { ...editable, startsAt: "2030-06-01T19:30:00" },
    },
    {
      label: "fractional price",
      body: { ...editable, ticketPriceMinor: 49950.5 },
    },
    { label: "negative price", body: { ...editable, ticketPriceMinor: -1 } },
    {
      label: "price beyond the integer range",
      body: { ...editable, ticketPriceMinor: 2_147_483_648 },
    },
  ])("rejects $label with the standard envelope", async ({ body }) => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS), { eventCode: "UNTOUCHED" });

    const response = await putEvent(event.id, body, token);

    expectValidationError(response);

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.eventCode).toBe("UNTOUCHED");
  });

  it("rejects a malformed event id", async () => {
    const { token } = await createSessionFixture("ADMIN");

    const response = await putEvent("not-a-uuid", editable, token);

    expectValidationError(response);
  });

  it("rejects unauthenticated access", async () => {
    const event = await seedEvent(future(HOUR_MS));

    const response = await putEvent(event.id, editable);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Authentication required." },
    });
  });

  it("rejects an ordinary user", async () => {
    const { token } = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS));

    const response = await putEvent(event.id, editable, token);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: { code: "FORBIDDEN", message: "Admin access required." },
    });
  });

  it("returns 404 for a missing event", async () => {
    const { token } = await createSessionFixture("ADMIN");

    const response = await putEvent("00000000-0000-4000-8000-000000000000", editable, token);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Event not found." },
    });
  });

  it("returns 404 for an archived event", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS), {
      eventCode: "ARCHIVED",
      deletedAt: new Date(),
    });

    const response = await putEvent(event.id, editable, token);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Event not found." },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.eventCode).toBe("ARCHIVED");
  });

  it("judges reopening with the database clock", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(-HOUR_MS), { eventCode: "DB-CLOCK" });
    // Compute the new start before mocking, so it cannot collapse onto the
    // event's existing start instant.
    const reopenedAt = future(HOUR_MS).toISOString();
    // The app clock is two hours behind; the event has still started in the DB.
    const spy = vi.spyOn(Date, "now").mockReturnValue(Date.now() - 2 * HOUR_MS);

    try {
      const response = await putEvent(
        event.id,
        { ...editable, startsAt: reopenedAt },
        token,
      );

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe("EVENT_ALREADY_STARTED");
    } finally {
      spy.mockRestore();
    }
  });

  it("rejects reopening a started event", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(-HOUR_MS), { eventCode: "STARTED" });

    const response = await putEvent(event.id, { ...editable, startsAt: editable.startsAt }, token);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "EVENT_ALREADY_STARTED",
        message: "Started events cannot be rescheduled.",
      },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.startsAt.getTime()).toBe(event.startsAt.getTime());
  });

  it("allows editing a started event without moving its start", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(-HOUR_MS), { eventCode: "STARTED" });

    const response = await putEvent(
      event.id,
      { ...editable, startsAt: event.startsAt.toISOString(), name: "Corrected Name" },
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body.event.name).toBe("Corrected Name");
  });

  it("rejects rescheduling an event with confirmed bookings", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(24 * HOUR_MS), { eventCode: "SOLD" });
    await seedBooking(event.id, { unitPriceMinor: 49950 });

    const response = await putEvent(
      event.id,
      { ...editable, startsAt: future(48 * HOUR_MS).toISOString() },
      token,
    );

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "EVENT_HAS_CONFIRMED_BOOKINGS",
        message: "Events with confirmed bookings cannot be rescheduled.",
      },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.startsAt.getTime()).toBe(event.startsAt.getTime());
  });

  it("allows a price change when confirmed bookings exist", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(24 * HOUR_MS), { eventCode: "SOLD" });
    await seedBooking(event.id, { unitPriceMinor: 49950 });

    const response = await putEvent(
      event.id,
      { ...editable, startsAt: event.startsAt.toISOString(), ticketPriceMinor: 60000 },
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body.event.ticketPriceMinor).toBe(60000);
  });

  it("waits for a held row lock before mutating", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(24 * HOUR_MS), { eventCode: "LOCKED" });
    const holder = createPrismaClient();

    try {
      const lock = await holdEventLock(holder, event.id);

      try {
        // Chaining starts the lazy supertest request before we poll.
        const update = putEvent(
          event.id,
          { ...editable, startsAt: event.startsAt.toISOString(), name: "After Lock" },
          token,
        ).then((response) => response);
        // Queued on this row, proven by the blocking graph rather than a delay.
        await waitForBlockedRequests(prisma, lock.holderPid, 1);
        lock.release();

        const response = await update;
        expect(response.status).toBe(200);
        expect(response.body.event.name).toBe("After Lock");
      } finally {
        lock.release();
        await lock.transaction.catch(() => undefined);
      }
    } finally {
      await holder.$disconnect();
    }
  });
});
