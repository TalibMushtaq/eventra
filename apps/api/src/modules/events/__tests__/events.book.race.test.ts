import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { createPrismaClient, disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { seedEvent } from "../../../../tests/event-fixture.js";
import { createSessionFixture } from "../../../../tests/session-fixture.js";

const trustedOrigin = "http://localhost:5173";
const HOUR_MS = 60 * 60 * 1000;
const future = (offsetMs: number) => new Date(Date.now() + offsetMs);

/** A response as supertest resolves it, used where the request starts early. */
type ApiResponse = request.Response;

type TestPrismaClient = ReturnType<typeof createPrismaClient>;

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
 * partially applied transaction shows up here regardless of which response the
 * race produced.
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

/** Distinct backend PIDs prove the two requests cannot share one connection. */
async function expectIndependentConnections(
  firstDb: TestPrismaClient,
  secondDb: TestPrismaClient,
) {
  const [first] = await firstDb.$queryRaw<Array<{ pid: number }>>`
    SELECT pg_backend_pid() AS pid
  `;
  const [second] = await secondDb.$queryRaw<Array<{ pid: number }>>`
    SELECT pg_backend_pid() AS pid
  `;

  expect(first?.pid).not.toBe(second?.pid);
}

/**
 * Wait until some session is blocked on a lock.
 *
 * A queued lock only appears in pg_locks while the statement waits, so seeing
 * a non-granted lock is evidence that the request reached the database and is
 * contending instead of merely being slow to start.
 */
async function waitForBlockedLock(
  db: TestPrismaClient,
  budgetMs = 2_000,
): Promise<void> {
  const deadline = Date.now() + budgetMs;

  while (Date.now() < deadline) {
    const [row] = await db.$queryRaw<Array<{ waiting: number }>>`
      SELECT count(*)::int AS waiting FROM pg_locks WHERE NOT granted
    `;

    if ((row?.waiting ?? 0) >= 1) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 10));
  }

  throw new Error("no session reported a waiting lock within the poll budget");
}

/** Wait until a computed instant so the hold tracks the event, not a guess. */
async function waitUntil(instantMs: number): Promise<void> {
  while (Date.now() < instantMs) {
    const remaining = Math.max(1, instantMs - Date.now());
    await new Promise((resolve) => setTimeout(resolve, Math.min(20, remaining)));
  }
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

    try {
      await expectIndependentConnections(firstDb, secondDb);

      const responses = await Promise.all([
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

      // The row lock lets one sale through; the other then sees zero seats.
      const statuses = responses
        .map((response) => response.status)
        .sort((left, right) => left - right);
      expect(statuses).toEqual([201, 409]);

      const conflict = responses.find((response) => response.status === 409);
      expect(conflict?.body).toEqual({
        error: {
          code: "INSUFFICIENT_SEATS",
          message: "Not enough seats available.",
        },
      });
    } finally {
      await Promise.all([firstDb.$disconnect(), secondDb.$disconnect()]);
    }

    const stored = await expectInventoryInvariant(event.id);
    expect(stored.seatsAvailable).toBe(0);
    expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(1);
  });

  it(
    "rejects a booking that waits on the lock until the event starts",
    async () => {
      const { token } = await createSessionFixture("USER");
      // Short lead time is the point: the request queues while the event is
      // still upcoming and must lose eligibility by the time it reads the
      // clock after the lock is released.
      const startsAt = new Date(Date.now() + 1_500);
      const event = await seedEvent(startsAt, { capacity: 5, seatsAvailable: 5 });
      const locker = createPrismaClient();
      const bookerDb = createPrismaClient();
      const observer = createPrismaClient();

      // Declared before the try so a failure can always release the row lock
      // instead of leaving the socket waiting for the transaction timeout.
      let releaseLock: () => void = () => undefined;
      let holdingTransaction: Promise<unknown> | undefined;

      try {
        let announceLocked: () => void = () => undefined;
        const lockHeld = new Promise<void>((resolve) => {
          announceLocked = resolve;
        });
        const release = new Promise<void>((resolve) => {
          releaseLock = resolve;
        });

        holdingTransaction = locker.$transaction(async (tx) => {
          // Same row and lock mode the booking path uses, held until released.
          await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${event.id}::uuid FOR UPDATE`;
          announceLocked();
          await release;
        });

        await lockHeld;

        // Start the request without awaiting it, so it queues on the lock.
        // Both callbacks are attached now, so a rejection cannot surface as an
        // unhandled rejection while the test is still polling.
        let bookingResponse: ApiResponse | undefined;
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

        // Prove the request is actually waiting on the row lock.
        await waitForBlockedLock(observer);

        // Wait for the start instant rather than sleeping a guessed duration;
        // stays well inside Prisma's 5 s interactive transaction timeout.
        await waitUntil(startsAt.getTime() + 50);

        releaseLock();
        await holdingTransaction;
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
        // Idempotent: resolving an already-released promise is a no-op.
        releaseLock();
        await holdingTransaction?.catch(() => undefined);
        await Promise.all([
          locker.$disconnect(),
          bookerDb.$disconnect(),
          observer.$disconnect(),
        ]);
      }

      const stored = await expectInventoryInvariant(event.id);
      expect(stored.seatsAvailable).toBe(5);
      expect(await prisma.booking.count({ where: { eventId: event.id } })).toBe(0);
    },
    // The test spans a real start instant plus lock polling; the default 5 s
    // per-test budget leaves too little room on a slow machine.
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

    try {
      await expectIndependentConnections(bookingDb, adminDb);

      const [booking, addition] = await Promise.all([
        book(
          event.id,
          { tickets: 2 },
          userToken,
          createApp({ prisma: bookingDb }),
        ),
        addSeats(event.id, { seats: 5 }, adminToken, createApp({ prisma: adminDb })),
      ]);

      // Both operations are additive to different counters, so order must not
      // matter and neither may lose the other's write.
      expect(booking.status).toBe(201);
      expect(addition.status).toBe(200);
    } finally {
      await Promise.all([bookingDb.$disconnect(), adminDb.$disconnect()]);
    }

    const stored = await expectInventoryInvariant(event.id);
    // Seeded 10, five added, two sold: 15 = 13 + 2.
    expect(stored.capacity).toBe(15);
    expect(stored.seatsAvailable).toBe(13);

    const bookings = await prisma.booking.findMany({ where: { eventId: event.id } });
    expect(bookings).toHaveLength(1);
    expect(bookings[0]?.ticketCount).toBe(2);
  });

  it("serializes booking against archival", async () => {
    const { token: userToken } = await createSessionFixture("USER");
    const { token: adminToken } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(2 * HOUR_MS), {
      capacity: 5,
      seatsAvailable: 5,
    });
    const bookingDb = createPrismaClient();
    const adminDb = createPrismaClient();

    let bookingFirst = false;

    try {
      await expectIndependentConnections(bookingDb, adminDb);

      const [booking, deletion] = await Promise.all([
        book(
          event.id,
          { tickets: 2 },
          userToken,
          createApp({ prisma: bookingDb }),
        ),
        deleteEvent(event.id, adminToken, createApp({ prisma: adminDb })),
      ]);

      // The row lock allows exactly two serial orders: the sale lands first and
      // archival refuses, or archival lands first and the sale sees a gone row.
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
        expect(booking.body).toEqual({
          error: { code: "NOT_FOUND", message: "Event not found." },
        });
      }
    } finally {
      await Promise.all([bookingDb.$disconnect(), adminDb.$disconnect()]);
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
