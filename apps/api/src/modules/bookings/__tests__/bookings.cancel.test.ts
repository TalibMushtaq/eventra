import { randomUUID } from "node:crypto";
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
import { seedBooking } from "../../../../tests/booking-fixture.js";
import { seedEvent } from "../../../../tests/event-fixture.js";
import { createSessionFixture } from "../../../../tests/session-fixture.js";
import {
  createBookingsRepository,
  type BookingTransaction,
  type BookingsRepository,
} from "../bookings.repository.js";
import { createBookingsService } from "../bookings.service.js";

const trustedOrigin = "http://localhost:5173";
const HOUR_MS = 60 * 60 * 1000;
const future = (offsetMs: number) => new Date(Date.now() + offsetMs);

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

function cancel(
  id: string,
  token: string,
  app: ReturnType<typeof createApp> = createApp(),
) {
  return request(app)
    .post(`/api/bookings/${id}/cancel`)
    .set("Cookie", `session=${token}`)
    // Cookie-bearing mutations must identify a trusted origin.
    .set("Origin", trustedOrigin);
}

function cancelWithoutSession(id: string) {
  return request(createApp())
    .post(`/api/bookings/${id}/cancel`)
    .set("Origin", trustedOrigin);
}

/**
 * Assert the centralized error contract once per failure case.
 *
 * Exact equality keeps a mismatched code or message (or a fallback route error)
 * from passing as the expected failure.
 */
function expectApiError(
  response: { status: number; body: unknown },
  status: number,
  code: string,
  message: string,
): void {
  expect(response.status).toBe(status);
  expect(response.body).toEqual({ error: { code, message } });
}

/**
 * Assert the inventory invariant on the shared client.
 *
 * capacity = seatsAvailable + every confirmed ticket, so a lost restoration or
 * a partially applied transaction shows up regardless of the response.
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

/**
 * Wrap the real repository so seat restoration fails after the status update.
 *
 * No HTTP seam can force a mid-transaction write failure, so the failure is
 * injected into the same transaction client the service already uses. Only the
 * transaction can keep the event counters and the booking row consistent.
 */
function createRepositoryWithFailingSeatRestore(): BookingsRepository {
  const base = createBookingsRepository(prisma);

  return {
    ...base,
    async transaction<T>(
      work: (tx: BookingTransaction) => Promise<T>,
    ): Promise<T> {
      return base.transaction((tx) =>
        work({
          ...tx,
          bookings: {
            ...tx.bookings,
            restoreSeats: async (): Promise<never> => {
              throw new Error("simulated restore failure");
            },
          },
        }),
      );
    },
  };
}

describe("POST /api/bookings/:id/cancel", () => {
  it("cancels the owner's confirmed booking and restores its seats", async () => {
    const { user, token } = await createSessionFixture("USER");
    // Seeded as if a two-ticket sale already happened.
    const event = await seedEvent(future(48 * HOUR_MS), {
      capacity: 10,
      seatsAvailable: 8,
    });
    const bookedAt = future(-HOUR_MS);
    const booking = await seedBooking(event.id, {
      userId: user.id,
      status: "CONFIRMED",
      ticketCount: 2,
      unitPriceMinor: 49950,
      bookedAt,
    });

    const response = await cancel(booking.id, token);

    expect(response.status).toBe(200);
    // The stored snapshot is echoed untouched; only the status moves.
    expect(response.body).toEqual({
      booking: {
        id: booking.id,
        eventId: event.id,
        tickets: 2,
        unitPriceMinor: 49950,
        totalPriceMinor: "99900",
        status: "CANCELLED",
        bookedAt: bookedAt.toISOString(),
      },
    });

    const stored = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(stored.status).toBe("CANCELLED");
    expect(stored.cancelledAt).toBeInstanceOf(Date);
    expect(stored.unitPriceMinor).toBe(49950);
    expect(stored.totalPriceMinor).toBe(99900n);
    expect(stored.bookedAt.getTime()).toBe(bookedAt.getTime());

    const storedEvent = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
    });
    // Restoring the stored quantity is the only inventory change; capacity is
    // the organizer's number and must not follow the cancellation.
    expect(storedEvent.seatsAvailable).toBe(10);
    expect(storedEvent.capacity).toBe(10);

    await expectInventoryInvariant(event.id);

    const history = await request(createApp())
      .get("/api/bookings/me")
      .set("Cookie", `session=${token}`);
    expect(history.status).toBe(200);
    expect(history.body.bookings).toEqual([
      expect.objectContaining({ id: booking.id, status: "CANCELLED" }),
    ]);
  });

  it("rejects anonymous cancellation without changing the booking", async () => {
    const { user } = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS), {
      capacity: 10,
      seatsAvailable: 8,
    });
    const booking = await seedBooking(event.id, {
      userId: user.id,
      ticketCount: 2,
    });

    const response = await cancelWithoutSession(booking.id);

    expectApiError(response, 401, "UNAUTHENTICATED", "Authentication required.");

    const stored = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(stored.status).toBe("CONFIRMED");
    expect(stored.cancelledAt).toBeNull();
    const storedEvent = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
    });
    expect(storedEvent.seatsAvailable).toBe(8);
  });

  it("forbids cancelling someone else's booking", async () => {
    const owner = await createSessionFixture("USER");
    const caller = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS), {
      capacity: 10,
      seatsAvailable: 8,
    });
    const booking = await seedBooking(event.id, {
      userId: owner.user.id,
      ticketCount: 2,
    });

    const response = await cancel(booking.id, caller.token);

    expectApiError(
      response,
      403,
      "FORBIDDEN",
      "You can only cancel your own bookings.",
    );

    // Ownership is checked before any write, so nothing moved for either party.
    const stored = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(stored.status).toBe("CONFIRMED");
    expect(stored.cancelledAt).toBeNull();
    const storedEvent = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
    });
    expect(storedEvent.seatsAvailable).toBe(8);
  });

  it("returns 404 for a booking that does not exist", async () => {
    const { token } = await createSessionFixture("USER");

    // A well-formed id that matches no row, so only the lookup can answer.
    const response = await cancel(randomUUID(), token);

    expectApiError(response, 404, "NOT_FOUND", "Booking not found.");
  });

  it("rejects a second cancellation and restores seats exactly once", async () => {
    const { user, token } = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS), {
      capacity: 10,
      seatsAvailable: 8,
    });
    const booking = await seedBooking(event.id, {
      userId: user.id,
      ticketCount: 2,
    });

    const first = await cancel(booking.id, token);
    expect(first.status).toBe(200);
    expect(first.body.booking.status).toBe("CANCELLED");

    const firstStored = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(firstStored.cancelledAt).toBeInstanceOf(Date);

    const second = await cancel(booking.id, token);

    expectApiError(
      second,
      409,
      "BOOKING_ALREADY_CANCELLED",
      "This booking is already cancelled.",
    );

    const storedEvent = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
    });
    // Restored by the first cancellation only, never twice.
    expect(storedEvent.seatsAvailable).toBe(10);

    const finalStored = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(finalStored.status).toBe("CANCELLED");
    // The rejected attempt must not rewrite the cancellation instant.
    expect(finalStored.cancelledAt?.getTime()).toBe(firstStored.cancelledAt?.getTime());
  });

  it("refuses to cancel a booking for an event that already started", async () => {
    const { user, token } = await createSessionFixture("USER");
    const event = await seedEvent(future(-HOUR_MS), {
      capacity: 5,
      seatsAvailable: 3,
    });
    const booking = await seedBooking(event.id, {
      userId: user.id,
      ticketCount: 2,
    });

    const response = await cancel(booking.id, token);

    expectApiError(
      response,
      409,
      "EVENT_ALREADY_STARTED",
      "Started events cannot be cancelled.",
    );

    const stored = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(stored.status).toBe("CONFIRMED");
    expect(stored.cancelledAt).toBeNull();
    const storedEvent = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
    });
    expect(storedEvent.seatsAvailable).toBe(3);
  });

  it("lets exactly one of two simultaneous cancellations win", async () => {
    const { user, token } = await createSessionFixture("USER");
    const event = await seedEvent(future(2 * HOUR_MS), {
      capacity: 10,
      seatsAvailable: 8,
    });
    const booking = await seedBooking(event.id, {
      userId: user.id,
      ticketCount: 2,
    });
    const firstDb = createPrismaClient();
    const secondDb = createPrismaClient();
    const holder = createPrismaClient();

    try {
      await expectIndependentConnections(firstDb, secondDb);

      // Queue both cancellations behind the row lock so the race is proven,
      // not assumed from two promises that could have run one after the other.
      const lock = await holdEventLock(holder, event.id);

      try {
        const responses = Promise.all([
          cancel(booking.id, token, createApp({ prisma: firstDb })),
          cancel(booking.id, token, createApp({ prisma: secondDb })),
        ]);

        await waitForBlockedRequests(prisma, lock.holderPid, 2);
        lock.release();

        const [first, second] = await responses;

        // The first transaction cancels; the second re-reads under both locks
        // and finds the booking no longer confirmed.
        const statuses = [first.status, second.status].sort(
          (left, right) => left - right,
        );
        expect(statuses).toEqual([200, 409]);

        const conflict = [first, second].find((response) => response.status === 409);
        expect(conflict?.body).toEqual({
          error: {
            code: "BOOKING_ALREADY_CANCELLED",
            message: "This booking is already cancelled.",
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

    // Restored once for the single accepted cancellation.
    const storedEvent = await expectInventoryInvariant(event.id);
    expect(storedEvent.seatsAvailable).toBe(10);
    expect(storedEvent.capacity).toBe(10);

    const stored = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(stored.status).toBe("CANCELLED");
    expect(stored.cancelledAt).toBeInstanceOf(Date);
  });

  it(
    "rejects a cancellation that waits on the lock until the event starts",
    async () => {
      const { user, token } = await createSessionFixture("USER");
      // The lead time is the point: the request queues while the event is still
      // upcoming and must lose eligibility by the time it reads the clock.
      const startsAt = new Date(Date.now() + 2_000);
      const event = await seedEvent(startsAt, { capacity: 5, seatsAvailable: 3 });
      const booking = await seedBooking(event.id, {
        userId: user.id,
        ticketCount: 2,
      });
      const cancellerDb = createPrismaClient();
      const holder = createPrismaClient();

      try {
        const lock = await holdEventLock(holder, event.id);

        try {
          let cancelResponse: request.Response | undefined;
          let cancelError: unknown;
          const cancelDone = cancel(
            booking.id,
            token,
            createApp({ prisma: cancellerDb }),
          ).then(
            (response) => {
              cancelResponse = response;
            },
            (error: unknown) => {
              cancelError = error;
            },
          );

          // Prove the request is waiting on this row while the event is still
          // upcoming; otherwise the 409 would only prove the start had already
          // passed when the request arrived.
          await waitForBlockedRequests(prisma, lock.holderPid, 1);
          const blockedAt = await readDatabaseClock(prisma);
          if (blockedAt.getTime() >= startsAt.getTime()) {
            throw new Error(
              "test lost its pre-start window before the cancellation queued",
            );
          }

          // Wait on the database clock, the same clock the service uses.
          await waitForDatabaseClock(prisma, startsAt.getTime() + 50);
          lock.release();
          await cancelDone;

          if (cancelError) {
            throw cancelError;
          }

          expectApiError(
            cancelResponse ?? { status: 0, body: undefined },
            409,
            "EVENT_ALREADY_STARTED",
            "Started events cannot be cancelled.",
          );
        } finally {
          lock.release();
          await lock.transaction.catch(() => undefined);
        }
      } finally {
        await Promise.all([cancellerDb.$disconnect(), holder.$disconnect()]);
      }

      const stored = await prisma.booking.findUniqueOrThrow({
        where: { id: booking.id },
      });
      expect(stored.status).toBe("CONFIRMED");
      expect(stored.cancelledAt).toBeNull();
      const storedEvent = await prisma.event.findUniqueOrThrow({
        where: { id: event.id },
      });
      expect(storedEvent.seatsAvailable).toBe(3);
    },
    // A real start instant plus lock polling; the default per-test budget is
    // too tight, and the lock hold must stay well under Prisma's 5 s timeout.
    20_000,
  );

  it("rolls the cancellation back when seat restoration fails", async () => {
    const user = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS), {
      capacity: 5,
      seatsAvailable: 3,
    });
    const booking = await seedBooking(event.id, {
      userId: user.user.id,
      ticketCount: 2,
    });

    const service = createBookingsService(
      createRepositoryWithFailingSeatRestore(),
    );

    await expect(
      service.cancelBooking(booking.id, user.user.id),
    ).rejects.toThrow("simulated restore failure");

    // The status update and the restoration share one transaction, so a failed
    // restoration must leave the sale intact.
    const stored = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(stored.status).toBe("CONFIRMED");
    expect(stored.cancelledAt).toBeNull();

    const storedEvent = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
    });
    expect(storedEvent.seatsAvailable).toBe(3);
    expect(storedEvent.capacity).toBe(5);
  });
  it("rejects a malformed booking id", async () => {
    const { token } = await createSessionFixture("USER");

    const response = await cancel("not-a-uuid", token);

    expectApiError(response, 400, "VALIDATION_ERROR", "Invalid request payload.");
  });

  it("restores exactly the sold tickets when other sales remain", async () => {
    const owner = await createSessionFixture("USER");
    const other = await createSessionFixture("USER");
    // capacity 10, two sales: 5 by another user and 2 by the owner.
    const event = await seedEvent(future(48 * HOUR_MS), {
      capacity: 10,
      seatsAvailable: 3,
    });
    await seedBooking(event.id, {
      userId: other.user.id,
      ticketCount: 5,
      bookedAt: future(-2 * HOUR_MS),
    });
    const booking = await seedBooking(event.id, {
      userId: owner.user.id,
      ticketCount: 2,
      bookedAt: future(-HOUR_MS),
    });

    const response = await cancel(booking.id, owner.token);

    expect(response.status).toBe(200);
    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    // A double restoration would leave 7 and only the invariant would notice.
    expect(stored.seatsAvailable).toBe(5);
    await expectInventoryInvariant(event.id);
  });

  it("prefers ownership over status for a foreign booking", async () => {
    const owner = await createSessionFixture("USER");
    const stranger = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS), { capacity: 5, seatsAvailable: 5 });
    const booking = await seedBooking(event.id, {
      userId: owner.user.id,
      status: "CANCELLED",
    });

    const response = await cancel(booking.id, stranger.token);

    expectApiError(
      response,
      403,
      "FORBIDDEN",
      "You can only cancel your own bookings.",
    );
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(stored.status).toBe("CANCELLED");
  });

  it("cancels two different bookings concurrently", async () => {
    const first = await createSessionFixture("USER");
    const second = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS), {
      capacity: 4,
      seatsAvailable: 0,
    });
    const firstBooking = await seedBooking(event.id, {
      userId: first.user.id,
      ticketCount: 2,
      bookedAt: future(-2 * HOUR_MS),
    });
    const secondBooking = await seedBooking(event.id, {
      userId: second.user.id,
      ticketCount: 2,
      bookedAt: future(-HOUR_MS),
    });
    const firstDb = createPrismaClient();
    const secondDb = createPrismaClient();
    const holder = createPrismaClient();

    try {
      await expectIndependentConnections(firstDb, secondDb);
      const lock = await holdEventLock(holder, event.id);

      try {
        const responses = Promise.all([
          cancel(firstBooking.id, first.token, createApp({ prisma: firstDb })),
          cancel(secondBooking.id, second.token, createApp({ prisma: secondDb })),
        ]);

        await waitForBlockedRequests(prisma, lock.holderPid, 2);
        lock.release();

        const [firstResponse, secondResponse] = await responses;
        expect([firstResponse.status, secondResponse.status]).toEqual([200, 200]);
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

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.seatsAvailable).toBe(4);
    await expectInventoryInvariant(event.id);
  });

  it("fails loudly when the conditional update affects no row", async () => {
    const { user } = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS), {
      capacity: 5,
      seatsAvailable: 3,
    });
    const booking = await seedBooking(event.id, {
      userId: user.id,
      ticketCount: 2,
    });
    const base = createBookingsRepository(prisma);
    const repository: BookingsRepository = {
      ...base,
      transaction: (work) =>
        base.transaction((tx) =>
          work({
            ...tx,
            bookings: { ...tx.bookings, cancelConfirmedBooking: async () => 0 },
          }),
        ),
    };

    const service = createBookingsService(repository);

    // Unreachable under the locks; it must surface as an unexpected failure,
    // never as a user-facing conflict.
    await expect(service.cancelBooking(booking.id, user.id)).rejects.toThrow(
      "Booking status changed before cancellation.",
    );
  });

});
