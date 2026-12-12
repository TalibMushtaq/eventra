import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { createSessionFixture } from "../../../../tests/session-fixture.js";

const HOUR_MS = 60 * 60 * 1000;
const future = (offsetMs: number) => new Date(Date.now() + offsetMs);

let sequence = 0;

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

interface SeedEventOptions {
  eventCode?: string;
  seatsAvailable?: number;
  deletedAt?: Date | null;
}

async function seedEvent(startsAt: Date, options: SeedEventOptions = {}) {
  sequence += 1;

  return prisma.event.create({
    data: {
      eventCode: options.eventCode ?? `EVENT-${sequence}`,
      name: "Spring Gala",
      venue: "Grand Hall",
      category: "Concert",
      startsAt,
      ticketPriceMinor: 49950,
      capacity: 10,
      seatsAvailable: options.seatsAvailable ?? 10,
      deletedAt: options.deletedAt ?? null,
    },
  });
}

function getEvents(token?: string) {
  const agent = request(createApp()).get("/api/events");

  if (token) {
    agent.set("Cookie", `session=${token}`);
  }

  return agent;
}

describe("GET /api/events", () => {
  it("returns upcoming events to an authenticated user", async () => {
    const { token } = await createSessionFixture("USER");
    const event = await seedEvent(future(2 * HOUR_MS));

    const response = await getEvents(token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      events: [
        {
          id: event.id,
          eventCode: event.eventCode,
          name: "Spring Gala",
          venue: "Grand Hall",
          category: "Concert",
          startsAt: event.startsAt.toISOString(),
          ticketPriceMinor: 49950,
          capacity: 10,
          seatsAvailable: 10,
        },
      ],
    });
  });

  it("rejects anonymous access", async () => {
    const response = await getEvents();

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Authentication required." },
    });
  });

  it("returns an empty list when nothing is upcoming", async () => {
    const { token } = await createSessionFixture("USER");
    await seedEvent(future(-2 * HOUR_MS));

    const response = await getEvents(token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ events: [] });
  });

  it("excludes past and archived events", async () => {
    const { token } = await createSessionFixture("USER");
    const active = await seedEvent(future(HOUR_MS), { eventCode: "ACTIVE" });
    await seedEvent(future(-HOUR_MS), { eventCode: "PAST" });
    await seedEvent(future(HOUR_MS), {
      eventCode: "ARCHIVED",
      deletedAt: new Date(),
    });

    const response = await getEvents(token);

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { eventCode: string }) => event.eventCode)).toEqual([
      active.eventCode,
    ]);
  });

  it("excludes an event once its start time has passed", async () => {
    const { token } = await createSessionFixture("USER");
    await seedEvent(new Date(Date.now() - 1), { eventCode: "JUST-STARTED" });
    await seedEvent(future(60_000), { eventCode: "STILL-UPCOMING" });

    const response = await getEvents(token);

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { eventCode: string }) => event.eventCode)).toEqual([
      "STILL-UPCOMING",
    ]);
  });

  it("includes sold-out events", async () => {
    const { token } = await createSessionFixture("USER");
    const soldOut = await seedEvent(future(HOUR_MS), {
      eventCode: "SOLD-OUT",
      seatsAvailable: 0,
    });

    const response = await getEvents(token);

    expect(response.status).toBe(200);
    expect(response.body.events).toHaveLength(1);
    expect(response.body.events[0]).toMatchObject({
      id: soldOut.id,
      seatsAvailable: 0,
    });
  });

  it("orders by start time and then id", async () => {
    const { token } = await createSessionFixture("USER");
    const sharedStart = future(HOUR_MS);
    const later = await seedEvent(future(3 * HOUR_MS), { eventCode: "LATER" });
    const sameStartFirst = await seedEvent(sharedStart, { eventCode: "SAME-A" });
    const sameStartSecond = await seedEvent(sharedStart, { eventCode: "SAME-B" });
    const earlier = await seedEvent(future(30 * 60 * 1000), { eventCode: "EARLIER" });

    const expected = [earlier, sameStartFirst, sameStartSecond, later]
      // Same start instant is tie-broken by ascending id, matching the UUID order.
      .sort(
        (left, right) =>
          left.startsAt.getTime() - right.startsAt.getTime() ||
          left.id.localeCompare(right.id),
      )
      .map((event) => event.id);

    const response = await getEvents(token);

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual(expected);
  });
});
