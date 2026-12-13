import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { seedEvent } from "../../../../tests/event-fixture.js";
import { createSessionFixture } from "../../../../tests/session-fixture.js";
import {
  createEventsRepository,
  type EventQueries,
  type EventsRepository,
} from "../events.repository.js";
import { createEventsService } from "../events.service.js";

const trustedOrigin = "http://localhost:5173";
const HOUR_MS = 60 * 60 * 1000;
const future = (offsetMs: number) => new Date(Date.now() + offsetMs);

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

function book(id: string, body: unknown, token?: string) {
  const agent = request(createApp()).post(`/api/events/${id}/book`);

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

/**
 * Wrap the real repository so the booking insert fails after the seat decrement.
 *
 * No HTTP seam can force a mid-transaction write failure, so the failure is
 * injected into the same transaction client the service already uses. Only the
 * transaction can keep the event counters and the booking table consistent.
 */
function createRepositoryWithFailingBookingInsert(): EventsRepository {
  const base = createEventsRepository(prisma);

  return {
    ...base,
    async transaction<T>(work: (tx: EventQueries) => Promise<T>): Promise<T> {
      return base.transaction((tx) =>
        work({
          ...tx,
          createBooking: async (): Promise<never> => {
            throw new Error("simulated insert failure");
          },
        } as unknown as EventQueries),
      );
    },
  };
}

/** The service method lands with the implementation; type it here until then. */
type BookingService = ReturnType<typeof createEventsService> & {
  bookTickets(eventId: string, userId: string, ticketCount: number): Promise<unknown>;
};

describe("POST /api/events/:id/book", () => {
  it("creates a confirmed booking for the session user and decrements availability", async () => {
    const { user, token } = await createSessionFixture("USER");
    const event = await seedEvent(future(48 * HOUR_MS), {
      ticketPriceMinor: 49950,
      capacity: 10,
      seatsAvailable: 10,
    });

    const response = await book(event.id, { ticketCount: 2 }, token);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      booking: {
        id: expect.any(String),
        eventId: event.id,
        ticketCount: 2,
        unitPriceMinor: 49950,
        // A bigint must reach the client as a JSON string, never a number.
        totalPriceMinor: "99900",
        status: "CONFIRMED",
        bookedAt: expect.any(String),
      },
    });

    // The response is the booking contract, nothing more.
    expect(Object.keys(response.body.booking).sort()).toEqual([
      "bookedAt",
      "eventId",
      "id",
      "status",
      "ticketCount",
      "totalPriceMinor",
      "unitPriceMinor",
    ]);

    const bookedAt = response.body.booking.bookedAt;
    expect(Number.isNaN(Date.parse(bookedAt))).toBe(false);
    expect(new Date(bookedAt).toISOString()).toBe(bookedAt);

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.seatsAvailable).toBe(8);

    // The actor and the price come from the server, never from the payload.
    expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(1);
    const booking = await prisma.booking.findFirstOrThrow({
      where: { eventId: event.id },
    });
    expect(booking.userId).toBe(user.id);
    expect(booking.unitPriceMinor).toBe(49950);
    expect(booking.totalPriceMinor).toBe(99900n);
    expect(booking.status).toBe("CONFIRMED");
    expect(booking.cancelledAt).toBeNull();

    const confirmed = await prisma.booking.aggregate({
      where: { eventId: event.id, status: "CONFIRMED" },
      _sum: { ticketCount: true },
    });
    // Inventory invariant: capacity = availability + confirmed ticket counts.
    expect(stored.capacity).toBe(
      stored.seatsAvailable + (confirmed._sum.ticketCount ?? 0),
    );
  });

  it("sells the last seat and keeps the sold-out event discoverable", async () => {
    const { token } = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS), { capacity: 1, seatsAvailable: 1 });

    const response = await book(event.id, { ticketCount: 1 }, token);

    expect(response.status).toBe(201);
    expect(response.body.booking).toMatchObject({
      eventId: event.id,
      ticketCount: 1,
      totalPriceMinor: "49950",
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.seatsAvailable).toBe(0);

    const listed = await request(createApp())
      .get("/api/events")
      .set("Cookie", `session=${token}`);

    expect(listed.status).toBe(200);
    // Sold out is a state, not an exclusion.
    expect(listed.body.events).toEqual([
      expect.objectContaining({ id: event.id, seatsAvailable: 0 }),
    ]);
  });

  it.each([
    { label: "missing quantity", body: {} },
    { label: "zero tickets", body: { ticketCount: 0 } },
    { label: "negative tickets", body: { ticketCount: -1 } },
    { label: "fractional tickets", body: { ticketCount: 1.5 } },
    { label: "string tickets", body: { ticketCount: "2" } },
    { label: "null tickets", body: { ticketCount: null } },
    {
      label: "tickets above the integer range",
      body: { ticketCount: 2_147_483_648 },
    },
    {
      label: "client-supplied status",
      body: { ticketCount: 1, status: "CANCELLED" },
    },
    {
      label: "client-supplied user",
      body: { ticketCount: 1, userId: "00000000-0000-4000-8000-000000000001" },
    },
  ])("rejects $label", async ({ body }) => {
    const { token } = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS), { capacity: 10, seatsAvailable: 10 });

    const response = await book(event.id, body, token);

    expectValidationError(response);

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.seatsAvailable).toBe(10);
    expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(0);
  });

  it("rejects a request larger than the remaining availability", async () => {
    const { token } = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS), { capacity: 10, seatsAvailable: 1 });

    const response = await book(event.id, { ticketCount: 2 }, token);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "INSUFFICIENT_SEATS",
        message: "Not enough seats available.",
      },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.seatsAvailable).toBe(1);
    expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(0);
  });

  it("rejects anonymous access", async () => {
    const event = await seedEvent(future(HOUR_MS), { capacity: 10, seatsAvailable: 10 });

    const response = await book(event.id, { ticketCount: 1 });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Authentication required." },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.seatsAvailable).toBe(10);
    expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(0);
  });

  it("returns 404 for a missing event", async () => {
    const { token } = await createSessionFixture("USER");

    const response = await book(randomUUID(), { ticketCount: 1 }, token);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Event not found." },
    });

    expect(await prisma.booking.count()).toBe(0);
  });

  it("returns 404 for an archived event", async () => {
    const { token } = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS), {
      capacity: 10,
      seatsAvailable: 5,
      deletedAt: new Date(),
    });

    const response = await book(event.id, { ticketCount: 1 }, token);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Event not found." },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.seatsAvailable).toBe(5);
    expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(0);
  });

  it("rejects a booking for an event that has already started", async () => {
    const { token } = await createSessionFixture("USER");
    const event = await seedEvent(future(-HOUR_MS), { capacity: 10, seatsAvailable: 5 });

    const response = await book(event.id, { ticketCount: 1 }, token);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "EVENT_ALREADY_STARTED",
        message: "Started events cannot be booked.",
      },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.seatsAvailable).toBe(5);
    expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(0);
  });

  it("snapshots the price at booking time and keeps the original total", async () => {
    const { token } = await createSessionFixture("USER");
    const event = await seedEvent(future(48 * HOUR_MS), {
      ticketPriceMinor: 49950,
      capacity: 10,
      seatsAvailable: 10,
    });

    const first = await book(event.id, { ticketCount: 2 }, token);
    expect(first.status).toBe(201);
    expect(first.body.booking.totalPriceMinor).toBe("99900");
    expect(typeof first.body.booking.totalPriceMinor).toBe("string");

    await prisma.event.update({
      where: { id: event.id },
      data: { ticketPriceMinor: 60000 },
    });

    // A later price edit must not rewrite an existing sale.
    const stored = await prisma.booking.findUniqueOrThrow({
      where: { id: first.body.booking.id },
    });
    expect(stored.unitPriceMinor).toBe(49950);
    expect(stored.totalPriceMinor).toBe(99900n);

    const second = await book(event.id, { ticketCount: 1 }, token);

    expect(second.status).toBe(201);
    expect(second.body.booking).toMatchObject({
      eventId: event.id,
      ticketCount: 1,
      unitPriceMinor: 60000,
      totalPriceMinor: "60000",
    });
    expect(typeof second.body.booking.totalPriceMinor).toBe("string");

    const storedSecond = await prisma.booking.findUniqueOrThrow({
      where: { id: second.body.booking.id },
    });
    expect(storedSecond.unitPriceMinor).toBe(60000);
    expect(storedSecond.totalPriceMinor).toBe(60000n);

    const storedEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(storedEvent.seatsAvailable).toBe(7);
  });

  it("keeps the exact total beyond JavaScript's safe integer range", async () => {
    const { token } = await createSessionFixture("USER");
    // 2_147_483_647 * 4_194_305 exceeds Number.MAX_SAFE_INTEGER, so Number
    // multiplication would drift by one and violate the database check.
    const price = 2_147_483_647;
    const count = 4_194_305;
    const event = await seedEvent(future(HOUR_MS), {
      ticketPriceMinor: price,
      capacity: count,
      seatsAvailable: count,
    });

    const response = await book(event.id, { ticketCount: count }, token);

    expect(response.status).toBe(201);
    expect(typeof response.body.booking.totalPriceMinor).toBe("string");
    expect(response.body.booking.totalPriceMinor).toBe("9007201398030335");

    const stored = await prisma.booking.findFirstOrThrow({
      where: { eventId: event.id },
    });
    expect(stored.totalPriceMinor).toBe(9_007_201_398_030_335n);
  });

  it("rejects a malformed event id", async () => {
    const { token } = await createSessionFixture("USER");

    const response = await book("not-a-uuid", { ticketCount: 1 }, token);

    expectValidationError(response);
    expect(await prisma.booking.count()).toBe(0);
  });

  it("rolls back the seat decrement when the booking insert fails", async () => {
    const { user } = await createSessionFixture("USER");
    const event = await seedEvent(future(48 * HOUR_MS), {
      capacity: 5,
      seatsAvailable: 5,
    });

    const service = createEventsService(
      createRepositoryWithFailingBookingInsert(),
    ) as BookingService;

    await expect(service.bookTickets(event.id, user.id, 2)).rejects.toThrow(
      "simulated insert failure",
    );

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.seatsAvailable).toBe(5);
    expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(0);
  });
});
