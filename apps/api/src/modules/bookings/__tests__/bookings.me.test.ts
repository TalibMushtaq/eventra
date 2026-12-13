import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { seedBooking } from "../../../../tests/booking-fixture.js";
import { seedEvent } from "../../../../tests/event-fixture.js";
import { createSessionFixture } from "../../../../tests/session-fixture.js";

const HOUR_MS = 60 * 60 * 1000;
const future = (offsetMs: number) => new Date(Date.now() + offsetMs);

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

function getMyBookings(token?: string) {
  const agent = request(createApp()).get("/api/bookings/me");

  if (token) {
    agent.set("Cookie", `session=${token}`);
  }

  return agent;
}

/** The public booking contract; owner and other internal columns must not leak. */
const bookingKeys = [
  "bookedAt",
  "event",
  "eventId",
  "id",
  "status",
  "tickets",
  "totalPriceMinor",
  "unitPriceMinor",
];

/**
 * Current event metadata travels with history so past and archived purchases
 * stay readable. It deliberately excludes the event's current price.
 */
const eventKeys = ["category", "eventCode", "name", "startsAt", "venue"];

describe("GET /api/bookings/me", () => {
  it("returns only the caller's bookings", async () => {
    const first = await createSessionFixture("USER");
    const second = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS));
    const bookedAt = future(-HOUR_MS);

    const mine = await seedBooking(event.id, {
      userId: first.user.id,
      bookedAt,
    });
    const theirs = await seedBooking(event.id, {
      userId: second.user.id,
      bookedAt: future(-2 * HOUR_MS),
    });

    const response = await getMyBookings(first.token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      bookings: [
        {
          id: mine.id,
          eventId: event.id,
          tickets: 1,
          unitPriceMinor: 1000,
          totalPriceMinor: "1000",
          status: "CONFIRMED",
          bookedAt: bookedAt.toISOString(),
          event: {
            eventCode: event.eventCode,
            name: "Spring Gala",
            venue: "Grand Hall",
            category: "Concert",
            startsAt: event.startsAt.toISOString(),
          },
        },
      ],
    });

    // The full contract, so an internal field such as userId cannot slip out.
    expect(Object.keys(response.body.bookings[0]).sort()).toEqual(bookingKeys);
    expect(Object.keys(response.body.bookings[0].event).sort()).toEqual(eventKeys);
    expect(response.body.bookings[0]).not.toHaveProperty("userId");
    expect(response.body.bookings[0].event).not.toHaveProperty("ticketPriceMinor");
    // The other user's row belongs to a different history.
    expect(JSON.stringify(response.body)).not.toContain(theirs.id);
  });

  it("returns an empty history for a user without bookings", async () => {
    const { token } = await createSessionFixture("USER");

    const response = await getMyBookings(token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ bookings: [] });
  });

  it("includes both confirmed and cancelled bookings", async () => {
    const { user, token } = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS));

    const confirmed = await seedBooking(event.id, {
      userId: user.id,
      status: "CONFIRMED",
      bookedAt: future(-2 * HOUR_MS),
    });
    const cancelled = await seedBooking(event.id, {
      userId: user.id,
      status: "CANCELLED",
      bookedAt: future(-HOUR_MS),
    });

    const response = await getMyBookings(token);

    expect(response.status).toBe(200);
    // History keeps cancellations; bookedAt descending puts the newer one first.
    expect(response.body.bookings).toEqual([
      expect.objectContaining({ id: cancelled.id, status: "CANCELLED" }),
      expect.objectContaining({ id: confirmed.id, status: "CONFIRMED" }),
    ]);
  });

  it("includes bookings for past and archived events", async () => {
    const { user, token } = await createSessionFixture("USER");
    const past = await seedEvent(future(-2 * HOUR_MS), { eventCode: "PAST" });
    const archived = await seedEvent(future(HOUR_MS), {
      eventCode: "ARCHIVED",
      deletedAt: new Date(),
    });

    const pastBooking = await seedBooking(past.id, {
      userId: user.id,
      bookedAt: future(-2 * HOUR_MS),
    });
    // Archival is only reachable without a confirmed sale, so the archived
    // row is a cancelled booking.
    const archivedBooking = await seedBooking(archived.id, {
      userId: user.id,
      status: "CANCELLED",
      bookedAt: future(-HOUR_MS),
    });

    const response = await getMyBookings(token);

    expect(response.status).toBe(200);
    // History is independent of the event's current lifecycle state.
    expect(response.body.bookings).toEqual([
      expect.objectContaining({
        id: archivedBooking.id,
        eventId: archived.id,
        status: "CANCELLED",
        event: expect.objectContaining({ eventCode: "ARCHIVED" }),
      }),
      expect.objectContaining({
        id: pastBooking.id,
        eventId: past.id,
        event: expect.objectContaining({ eventCode: "PAST" }),
      }),
    ]);

    // Discovery still hides both events, so history is their only view.
    const discovery = await request(createApp())
      .get("/api/events")
      .set("Cookie", `session=${token}`);
    const listedIds = discovery.body.events.map((row: { id: string }) => row.id);
    expect(listedIds).not.toContain(past.id);
    expect(listedIds).not.toContain(archived.id);
  });

  it("returns the stored price snapshot instead of the current event price", async () => {
    const { user, token } = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS), { ticketPriceMinor: 60000 });
    const booking = await seedBooking(event.id, {
      userId: user.id,
      unitPriceMinor: 49950,
      ticketCount: 2,
    });

    // Metadata follows the event; money follows the stored snapshot.
    await prisma.event.update({
      where: { id: event.id },
      data: { name: "Renamed Gala", ticketPriceMinor: 60000 },
    });

    const response = await getMyBookings(token);

    expect(response.status).toBe(200);
    expect(response.body.bookings).toEqual([
      expect.objectContaining({
        id: booking.id,
        unitPriceMinor: 49950,
        totalPriceMinor: "99900",
      }),
    ]);
    // A later price edit must not rewrite an existing sale.
    expect(response.body.bookings[0].unitPriceMinor).not.toBe(60000);
    expect(typeof response.body.bookings[0].totalPriceMinor).toBe("string");
    expect(response.body.bookings[0].event).toMatchObject({ name: "Renamed Gala" });
  });

  it("serializes a total beyond Number.MAX_SAFE_INTEGER as a decimal string", async () => {
    const { user, token } = await createSessionFixture("USER");
    // The endpoint is read-only, so availability does not need to reflect the
    // seeded row; only exact serialization matters here.
    const event = await seedEvent(future(HOUR_MS), {
      capacity: 4_194_305,
      seatsAvailable: 4_194_305,
    });
    const booking = await seedBooking(event.id, {
      userId: user.id,
      unitPriceMinor: 2_147_483_647,
      ticketCount: 4_194_305,
    });

    const response = await getMyBookings(token);

    expect(response.status).toBe(200);
    expect(response.body.bookings[0]).toMatchObject({
      id: booking.id,
      unitPriceMinor: 2_147_483_647,
      totalPriceMinor: "9007201398030335",
    });
    expect(typeof response.body.bookings[0].totalPriceMinor).toBe("string");
  });

  it("orders by bookedAt descending and then id ascending", async () => {
    const { user, token } = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS));
    const base = new Date(Date.now() - 4 * HOUR_MS);
    const sharedBookedAt = new Date(base.getTime() + 3 * HOUR_MS);

    const earliest = await seedBooking(event.id, {
      userId: user.id,
      bookedAt: base,
    });
    const middle = await seedBooking(event.id, {
      userId: user.id,
      bookedAt: new Date(base.getTime() + HOUR_MS),
    });
    const latest = await seedBooking(event.id, {
      userId: user.id,
      bookedAt: new Date(base.getTime() + 2 * HOUR_MS),
    });
    const sharedFirst = await seedBooking(event.id, {
      userId: user.id,
      bookedAt: sharedBookedAt,
    });
    const sharedSecond = await seedBooking(event.id, {
      userId: user.id,
      bookedAt: sharedBookedAt,
    });

    const response = await getMyBookings(token);

    expect(response.status).toBe(200);

    const rows: Array<{ id: string; bookedAt: string }> = response.body.bookings;
    // Derive the expected order from what the endpoint returned, so the test
    // pins the contract rather than any specific id values.
    const expected = [...rows]
      .sort(
        (left, right) =>
          Date.parse(right.bookedAt) - Date.parse(left.bookedAt) ||
          left.id.localeCompare(right.id),
      )
      .map((booking) => booking.id);

    expect(rows.map((booking) => booking.id)).toEqual(expected);

    const distinctIds = rows
      .map((booking) => booking.id)
      .filter((id) => [earliest.id, middle.id, latest.id].includes(id));
    expect(distinctIds).toEqual([latest.id, middle.id, earliest.id]);

    const sameTimeIds = rows
      .filter((booking) => booking.bookedAt === sharedBookedAt.toISOString())
      .map((booking) => booking.id);
    expect(sameTimeIds).toHaveLength(2);
    expect(sameTimeIds).toEqual(
      [sharedFirst.id, sharedSecond.id].sort((left, right) =>
        left.localeCompare(right),
      ),
    );
  });

  it("ignores a userId query parameter", async () => {
    const { user, token } = await createSessionFixture("USER");
    const other = await createSessionFixture("USER");
    const event = await seedEvent(future(HOUR_MS));
    await seedBooking(event.id, { userId: user.id });
    await seedBooking(event.id, { userId: other.user.id });

    const response = await request(createApp())
      .get(`/api/bookings/me?userId=${other.user.id}`)
      .set("Cookie", `session=${token}`);

    expect(response.status).toBe(200);
    expect(response.body.bookings).toHaveLength(1);
    expect(JSON.stringify(response.body)).not.toContain(other.user.id);
  });

  it("rejects anonymous access", async () => {
    const response = await getMyBookings();

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Authentication required." },
    });
  });
});
