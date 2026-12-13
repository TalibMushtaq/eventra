import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { createPrismaClient, disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import {
  expectIndependentConnections,
  holdEventLock,
  readDatabaseClock,
  waitForBlockedRequests,
  waitForDatabaseClock,
} from "../../../../tests/concurrency.js";
import { seedEvent } from "../../../../tests/event-fixture.js";
import { createSessionFixture } from "../../../../tests/session-fixture.js";

const trustedOrigin = "http://localhost:5173";
const HOUR_MS = 60 * 60 * 1000;
const future = (offsetMs: number) => new Date(Date.now() + offsetMs);

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

function book(
  id: string,
  body: unknown,
  token: string,
  app: ReturnType<typeof createApp> = createApp(),
) {
  return request(app)
    .post(`/api/events/${id}/book`)
    .set("Cookie", `session=${token}`)
    // Cookie-bearing mutations must identify a trusted origin.
    .set("Origin", trustedOrigin)
    .send(body as object);
}

function addSeats(
  id: string,
  body: unknown,
  token: string,
  app: ReturnType<typeof createApp> = createApp(),
) {
  return request(app)
    .post(`/api/events/${id}/add-seats`)
    .set("Cookie", `session=${token}`)
    .set("Origin", trustedOrigin)
    .send(body as object);
}

function deleteEvent(
  id: string,
  token: string,
  app: ReturnType<typeof createApp> = createApp(),
) {
  return request(app)
    .delete(`/api/events/${id}`)
    .set("Cookie", `session=${token}`)
    .set("Origin", trustedOrigin);
}

/**
 * Assert the inventory invariant on the shared client.
 *
 * capacity = seatsAvailable + every confirmed ticket, so a lost update or a
 * partially applied transaction shows up regardless of which response won.
 */
async function expectInventoryInvariant(eventId: string) {
  const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
  const confirmed = await prisma.booking.aggregate({
    where: { eventId, status: "CONFIRMED" },
    _sum: { ticketCount: true },
  });

  expect(event.capacity).toBe(
    event.seatsAvailable + (confirmed._sum.ticketCount ?? 0),
  );

  return event;
}

describe("POST /api/events/:id/book concurrency", () => {
  it("lets exactly one of two users win the last seat", async () => {
    const firstUser = await createSessionFixture("USER");
    const secondUser = await createSessionFixture("USER");
    const event = await seedEvent(future(2 * HOUR_MS), {
      capacity: 1,
      seatsAvailable: 1,
    });
    const firstDb = createPrismaClient();
    const secondDb = createPrismaClient();
    const holder = createPrismaClient();

    try {
      await expectIndependentConnections(firstDb, secondDb);

      // Queue both buyers behind the row lock so the race is proven, not
      // assumed from two promises that could have run one after the other.
      const lock = await holdEventLock(holder, event.id);

      try {
        const responses = Promise.all([
          book(
            event.id,
            { tickets: 1 },
            firstUser.token,
            createApp({ prisma: firstDb }),
          ),
          book(
            event.id,
            { tickets: 1 },
            secondUser.token,
            createApp({ prisma: secondDb }),
          ),
        ]);

        await waitForBlockedRequests(prisma, lock.holderPid, 2);
        lock.release();

        const [first, second] = await responses;

        // One sale lands; the other re-reads under the lock and finds no seat.
        const statuses = [first.status, second.status].sort((left, right) => left - right);
        expect(statuses).toEqual([201, 409]);

        const conflict = [first, second].find((response) => response.status === 409);
        expect(conflict?.body).toEqual({
          error: {
            code: "INSUFFICIENT_SEATS",
            message: "Not enough seats available.",
          },
        });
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

    const stored = await expectInventoryInvariant(event.id);
    expect(stored.seatsAvailable).toBe(0);
    expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(1);
  });

  it(
    "rejects a booking that waits on the lock until the event starts",
    async () => {
      const { token } = await createSessionFixture("USER");
      // The lead time is the point: the request queues while the event is still
      // upcoming and must lose eligibility by the time it reads the clock.
      const startsAt = new Date(Date.now() + 2_000);
      const event = await seedEvent(startsAt, { capacity: 5, seatsAvailable: 5 });
      const bookerDb = createPrismaClient();
      const holder = createPrismaClient();

      try {
        const lock = await holdEventLock(holder, event.id);

        try {
          let bookingResponse: request.Response | undefined;
          let bookingError: unknown;
          const bookingDone = book(
            event.id,
            { tickets: 1 },
            token,
            createApp({ prisma: bookerDb }),
          ).then(
            (response) => {
              bookingResponse = response;
            },
            (error: unknown) => {
              bookingError = error;
            },
          );

          // Prove the request is waiting on this row, while the event is still
          // upcoming; otherwise the 409 would only prove the event had started
          // before the request arrived.
          await waitForBlockedRequests(prisma, lock.holderPid, 1);
          const blockedAt = await readDatabaseClock(prisma);
          if (blockedAt.getTime() >= startsAt.getTime()) {
            throw new Error("test lost its pre-start window before the request queued");
          }

          // Wait on the database clock, the same clock the service uses.
          await waitForDatabaseClock(prisma, startsAt.getTime() + 50);
          lock.release();
          await bookingDone;

          if (bookingError) {
            throw bookingError;
          }

          expect(bookingResponse?.status).toBe(409);
          expect(bookingResponse?.body).toEqual({
            error: {
              code: "EVENT_ALREADY_STARTED",
              message: "Started events cannot be booked.",
            },
          });
        } finally {
          lock.release();
          await lock.transaction.catch(() => undefined);
        }
      } finally {
        await Promise.all([bookerDb.$disconnect(), holder.$disconnect()]);
      }

      const stored = await expectInventoryInvariant(event.id);
      expect(stored.seatsAvailable).toBe(5);
      expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(0);
    },
    // A real start instant plus lock polling; the default per-test budget is
    // too tight, and the lock hold must stay well under Prisma's 5 s timeout.
    20_000,
  );

  it("books and adds seats concurrently without breaking inventory", async () => {
    const { token: userToken } = await createSessionFixture("USER");
    const { token: adminToken } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(2 * HOUR_MS), {
      capacity: 10,
      seatsAvailable: 10,
    });
    const bookingDb = createPrismaClient();
    const adminDb = createPrismaClient();
    const holder = createPrismaClient();

    try {
      await expectIndependentConnections(bookingDb, adminDb);

      const lock = await holdEventLock(holder, event.id);

      try {
        const responses = Promise.all([
          book(
            event.id,
            { tickets: 2 },
            userToken,
            createApp({ prisma: bookingDb }),
          ),
          addSeats(
            event.id,
            { seats: 5 },
            adminToken,
            createApp({ prisma: adminDb }),
          ),
        ]);

        await waitForBlockedRequests(prisma, lock.holderPid, 2);
        lock.release();

        const [booking, addition] = await responses;

        // Both operations need the same row, so the lock decides the order and
        // neither may lose the other's write.
        expect(booking.status).toBe(201);
        expect(addition.status).toBe(200);
        expect(booking.body.booking.totalPriceMinor).toBe("99900");
      } finally {
        lock.release();
        await lock.transaction.catch(() => undefined);
      }
    } finally {
      await Promise.all([
        bookingDb.$disconnect(),
        adminDb.$disconnect(),
        holder.$disconnect(),
      ]);
    }

    const stored = await expectInventoryInvariant(event.id);
    // Seeded 10, five added, two sold: 15 = 13 + 2.
    expect(stored.capacity).toBe(15);
    expect(stored.seatsAvailable).toBe(13);

    const bookings = await prisma.booking.findMany({ where: { eventId: event.id } });
    expect(bookings).toHaveLength(1);
    expect(bookings[0]?.ticketCount).toBe(2);
    expect(bookings[0]?.unitPriceMinor).toBe(49950);
  });

  it("serializes booking against archival", async () => {
    const { token: userToken } = await createSessionFixture("USER");
    const { token: adminToken } = await createSessionFixture("ADMIN");
    // Enough seats that the only possible booking failure is archival.
    const event = await seedEvent(future(2 * HOUR_MS), {
      capacity: 5,
      seatsAvailable: 5,
    });
    const bookingDb = createPrismaClient();
    const adminDb = createPrismaClient();
    const holder = createPrismaClient();

    let bookingFirst = false;

    try {
      await expectIndependentConnections(bookingDb, adminDb);

      const lock = await holdEventLock(holder, event.id);

      try {
        const responses = Promise.all([
          book(
            event.id,
            { tickets: 2 },
            userToken,
            createApp({ prisma: bookingDb }),
          ),
          deleteEvent(event.id, adminToken, createApp({ prisma: adminDb })),
        ]);

        await waitForBlockedRequests(prisma, lock.holderPid, 2);
        lock.release();

        const [booking, deletion] = await responses;

        // The shared row lock allows exactly two serial orders: the sale lands
        // first and archival refuses, or archival lands first and the sale sees
        // a gone row.
        expect([
          [201, 409],
          [404, 204],
        ]).toContainEqual([booking.status, deletion.status]);

        bookingFirst = booking.status === 201;

        if (bookingFirst) {
          expect(deletion.body).toEqual({
            error: {
              code: "EVENT_HAS_CONFIRMED_BOOKINGS",
              message: "Events with confirmed bookings cannot be archived.",
            },
          });
        } else {
          expect(deletion.text).toBe("");
          expect(booking.body).toEqual({
            error: { code: "NOT_FOUND", message: "Event not found." },
          });
        }
      } finally {
        lock.release();
        await lock.transaction.catch(() => undefined);
      }
    } finally {
      await Promise.all([
        bookingDb.$disconnect(),
        adminDb.$disconnect(),
        holder.$disconnect(),
      ]);
    }

    const stored = await expectInventoryInvariant(event.id);

    if (bookingFirst) {
      expect(stored.deletedAt).toBeNull();
      expect(stored.seatsAvailable).toBe(3);
      expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(1);
    } else {
      expect(stored.deletedAt).toBeInstanceOf(Date);
      expect(stored.seatsAvailable).toBe(5);
      expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(0);
    }
  });
});
