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

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

function deleteEvent(
  id: string,
  token?: string,
  app: ReturnType<typeof createApp> = createApp(),
) {
  const agent = request(app).delete(`/api/events/${id}`);

  if (token) {
    agent.set("Cookie", `session=${token}`);
    // Cookie-bearing mutations must identify a trusted origin.
    agent.set("Origin", trustedOrigin);
  }

  return agent;
}

async function seedBooking(
  eventId: string,
  status: "CONFIRMED" | "CANCELLED" = "CONFIRMED",
) {
  const { user } = await createSessionFixture("USER");

  return prisma.booking.create({
    data: {
      userId: user.id,
      eventId,
      ticketCount: 1,
      unitPriceMinor: 1000,
      totalPriceMinor: 1000n,
      status,
      // Cancellation must not predate the booking, and the booking timestamp
      // defaults to the database clock, so pin both explicitly.
      bookedAt: new Date(Date.now() - 60_000),
      cancelledAt: status === "CANCELLED" ? new Date() : null,
    },
  });
}

describe("DELETE /api/events/:id", () => {
  it("archives an event without deleting the row", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS));

    const response = await deleteEvent(event.id, token);

    expect(response.status).toBe(204);
    expect(response.text).toBe("");

    const stored = await prisma.event.findUnique({ where: { id: event.id } });
    expect(stored).not.toBeNull();
    expect(stored?.deletedAt).toBeInstanceOf(Date);
  });

  it("removes the event from upcoming listings", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const archived = await seedEvent(future(HOUR_MS), { eventCode: "GONE" });
    const listed = await seedEvent(future(2 * HOUR_MS), { eventCode: "STAYS" });

    expect((await deleteEvent(archived.id, token)).status).toBe(204);

    const response = await request(createApp())
      .get("/api/events")
      .set("Cookie", `session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual([
      listed.id,
    ]);
  });

  it("treats a repeated deletion as missing", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS));

    expect((await deleteEvent(event.id, token)).status).toBe(204);

    const first = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    const repeated = await deleteEvent(event.id, token);

    expect(repeated.status).toBe(404);
    expect(repeated.body).toEqual({
      error: { code: "NOT_FOUND", message: "Event not found." },
    });

    // The original archival timestamp is preserved.
    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.deletedAt?.getTime()).toBe(first.deletedAt?.getTime());
  });

  it("keeps the event code reserved for future creates", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS), { eventCode: "RESERVED-CODE" });

    expect((await deleteEvent(event.id, token)).status).toBe(204);

    const creation = await request(createApp())
      .post("/api/events")
      .set("Cookie", `session=${token}`)
      .set("Origin", trustedOrigin)
      .send({
        eventCode: "reserved-code",
        name: "Replacement Show",
        venue: "Grand Hall",
        category: "Concert",
        startsAt: "2030-06-01T19:30:00+05:30",
        ticketPriceMinor: 10000,
        capacity: 10,
      });

    expect(creation.status).toBe(409);
    expect(creation.body.error.code).toBe("EVENT_CODE_IN_USE");
  });

  it("rejects archival while a confirmed booking exists", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS));
    await seedBooking(event.id, "CONFIRMED");

    const response = await deleteEvent(event.id, token);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "EVENT_HAS_CONFIRMED_BOOKINGS",
        message: "Events with confirmed bookings cannot be archived.",
      },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.deletedAt).toBeNull();
  });

  it("rejects archival for a started event with confirmed bookings", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(-HOUR_MS));
    await seedBooking(event.id, "CONFIRMED");

    const response = await deleteEvent(event.id, token);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EVENT_HAS_CONFIRMED_BOOKINGS");
  });

  it("archives when only cancelled bookings exist and keeps them", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS));
    const booking = await seedBooking(event.id, "CANCELLED");

    const response = await deleteEvent(event.id, token);

    expect(response.status).toBe(204);

    const storedBooking = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(storedBooking?.status).toBe("CANCELLED");
    const storedEvent = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(storedEvent.deletedAt).toBeInstanceOf(Date);
  });

  it("rejects a malformed event id", async () => {
    const { token } = await createSessionFixture("ADMIN");

    const response = await deleteEvent("not-a-uuid", token);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request payload." },
    });
  });

  it("rejects unauthenticated access", async () => {
    const event = await seedEvent(future(HOUR_MS));

    const response = await deleteEvent(event.id);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Authentication required." },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.deletedAt).toBeNull();
  });

  it("rejects an ordinary user", async () => {
    const { token } = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS));

    const response = await deleteEvent(event.id, token);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: { code: "FORBIDDEN", message: "Admin access required." },
    });

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.deletedAt).toBeNull();
  });

  it("returns 404 for a missing event", async () => {
    const { token } = await createSessionFixture("ADMIN");

    const response = await deleteEvent(
      "00000000-0000-4000-8000-000000000000",
      token,
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Event not found." },
    });
  });

  it("waits for a held row lock before archiving", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(HOUR_MS));
    const locker = createPrismaClient();

    try {
      let announceLocked: () => void = () => undefined;
      const lockHeld = new Promise<void>((resolve) => {
        announceLocked = resolve;
      });
      let releaseLock: () => void = () => undefined;
      const release = new Promise<void>((resolve) => {
        releaseLock = resolve;
      });

      const holdingTransaction = locker.$transaction(async (tx) => {
        // Same row and lock mode the archive path uses, held until released.
        await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${event.id}::uuid FOR UPDATE`;
        announceLocked();
        await release;
      });

      await lockHeld;

      let settled = false;
      const deletion = deleteEvent(event.id, token).then((response) => {
        settled = true;
        return response;
      });

      // The archive must still be waiting on FOR UPDATE at this point.
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(settled).toBe(false);

      releaseLock();
      await holdingTransaction;

      const response = await deletion;
      expect(response.status).toBe(204);
    } finally {
      await locker.$disconnect();
    }
  });
});
