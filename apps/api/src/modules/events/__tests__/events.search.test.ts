import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { disconnectPrisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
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

function searchEvents(query = "", token?: string) {
  const agent = request(createApp()).get(`/api/events/search${query}`);

  if (token) {
    agent.set("Cookie", `session=${token}`);
  }

  return agent;
}

function listEvents(token: string) {
  return request(createApp()).get("/api/events").set("Cookie", `session=${token}`);
}

async function seedCatalogue() {
  const gala = await seedEvent(future(2 * HOUR_MS), {
    eventCode: "SPRING-GALA",
    name: "Spring Gala",
    venue: "Grand Hall",
    category: "Concert",
  });
  const jazz = await seedEvent(future(3 * HOUR_MS), {
    eventCode: "AUTUMN-JAZZ",
    name: "Autumn Jazz",
    venue: "Blue Note",
    category: "Concert",
  });
  const market = await seedEvent(future(4 * HOUR_MS), {
    eventCode: "SPRING-MARKET",
    name: "Spring Market",
    venue: "Grand Hall",
    category: "Market",
  });
  const theatre = await seedEvent(future(5 * HOUR_MS), {
    eventCode: "WINTER-GALA",
    name: "Winter Gala",
    venue: "Opera House",
    category: "Theatre",
  });

  return { gala, jazz, market, theatre };
}

describe("GET /api/events/search", () => {
  it("matches name substrings case-insensitively", async () => {
    const { token } = await createSessionFixture("USER");
    const { gala, market, theatre, jazz } = await seedCatalogue();

    const response = await searchEvents("?name=GALA", token);

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual([
      gala.id,
      theatre.id,
    ]);
    expect(response.body.events.map((event: { id: string }) => event.id)).not.toContain(
      jazz.id,
    );
    expect(response.body.events.map((event: { id: string }) => event.id)).not.toContain(
      market.id,
    );
  });

  it("matches partial name fragments", async () => {
    const { token } = await createSessionFixture("USER");
    const { gala, market } = await seedCatalogue();

    const response = await searchEvents("?name=spr", token);

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual([
      gala.id,
      market.id,
    ]);
  });

  it("matches venue substrings case-insensitively", async () => {
    const { token } = await createSessionFixture("USER");
    const { gala, market } = await seedCatalogue();

    const response = await searchEvents("?venue=GRAND", token);

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual([
      gala.id,
      market.id,
    ]);
  });

  it("matches category exactly but ignores case and surrounding spaces", async () => {
    const { token } = await createSessionFixture("USER");
    const { gala, jazz } = await seedCatalogue();

    const exact = await searchEvents("?category=%20concert%20", token);
    expect(exact.status).toBe(200);
    expect(exact.body.events.map((event: { id: string }) => event.id)).toEqual([
      gala.id,
      jazz.id,
    ]);

    const partial = await searchEvents("?category=conc", token);
    expect(partial.status).toBe(200);
    expect(partial.body.events).toEqual([]);
  });

  it("combines filters with AND", async () => {
    const { token } = await createSessionFixture("USER");
    const { gala } = await seedCatalogue();

    const response = await searchEvents(
      "?name=spring&venue=grand&category=concert",
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual([
      gala.id,
    ]);

    const contradictory = await searchEvents("?name=spring&category=theatre", token);
    expect(contradictory.status).toBe(200);
    expect(contradictory.body.events).toEqual([]);
  });

  it("returns the same results as the listing endpoint without filters", async () => {
    const { token } = await createSessionFixture("USER");
    await seedCatalogue();

    const listed = await listEvents(token);
    const searched = await searchEvents("", token);

    expect(searched.status).toBe(200);
    expect(searched.body).toEqual(listed.body);
  });

  it("treats blank filters as absent", async () => {
    const { token } = await createSessionFixture("USER");
    await seedCatalogue();

    const listed = await listEvents(token);
    const searched = await searchEvents("?name=&venue=%20&category=", token);

    expect(searched.status).toBe(200);
    expect(searched.body).toEqual(listed.body);
  });

  it("returns an empty collection when nothing matches", async () => {
    const { token } = await createSessionFixture("USER");
    await seedCatalogue();

    const response = await searchEvents("?name=unheard-of", token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ events: [] });
  });

  it("excludes archived and started events that match the filter", async () => {
    const { token } = await createSessionFixture("USER");
    const { gala } = await seedCatalogue();
    await seedEvent(future(2 * HOUR_MS), {
      eventCode: "ARCHIVED-GALA",
      name: "Spring Gala",
      venue: "Grand Hall",
      category: "Concert",
      deletedAt: new Date(),
    });
    await seedEvent(future(-2 * HOUR_MS), {
      eventCode: "STARTED-GALA",
      name: "Spring Gala",
      venue: "Grand Hall",
      category: "Concert",
    });

    const response = await searchEvents("?name=spring%20gala", token);

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual([
      gala.id,
    ]);
  });

  it("includes sold-out events", async () => {
    const { token } = await createSessionFixture("USER");
    const soldOut = await seedEvent(future(HOUR_MS), {
      eventCode: "SOLD-OUT-GALA",
      name: "Spring Gala",
      venue: "Grand Hall",
      category: "Concert",
      capacity: 5,
      seatsAvailable: 0,
    });

    const response = await searchEvents("?name=gala", token);

    expect(response.status).toBe(200);
    expect(response.body.events).toEqual([
      expect.objectContaining({ id: soldOut.id, seatsAvailable: 0 }),
    ]);
  });

  it("orders by start time and then id", async () => {
    const { token } = await createSessionFixture("USER");
    const sharedStart = future(3 * HOUR_MS);
    const later = await seedEvent(future(6 * HOUR_MS), {
      eventCode: "GALA-LATE",
      name: "Gala Late",
    });
    const sameA = await seedEvent(sharedStart, { eventCode: "GALA-A", name: "Gala A" });
    const sameB = await seedEvent(sharedStart, { eventCode: "GALA-B", name: "Gala B" });

    const expected = [sameA, sameB, later]
      .sort(
        (left, right) =>
          left.startsAt.getTime() - right.startsAt.getTime() ||
          left.id.localeCompare(right.id),
      )
      .map((event) => event.id);

    const response = await searchEvents("?name=gala", token);

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual(expected);
  });

  it("rejects unauthenticated access", async () => {
    const response = await searchEvents("?name=gala");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Authentication required." },
    });
  });

  it("rejects an unrecognized query parameter", async () => {
    const { token } = await createSessionFixture("USER");

    const response = await searchEvents("?minPriceMinor=100", token);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request payload." },
    });
  });
});
