import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { disconnectPrisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { seedEvent } from "../../../../tests/event-fixture.js";
import { createSessionFixture } from "../../../../tests/session-fixture.js";

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

// Fixed far-future instants keep the "upcoming" rule stable. BASE_START is
// 2030-06-01T14:00:00Z expressed in +05:30, so every expectation below can be
// derived from one absolute instant rather than the machine's zone.
const BASE_START = "2030-06-01T19:30:00+05:30";
const BASE_MS = Date.parse(BASE_START);
const at = (offsetMs: number) => new Date(BASE_MS + offsetMs);

const VALIDATION_ERROR = {
  error: { code: "VALIDATION_ERROR", message: "Invalid request payload." },
};

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

/** Build the query string so offsets like +05:30 survive as %2B. */
function searchEvents(query: Record<string, string> = {}, token?: string) {
  const serialized = new URLSearchParams(query).toString();
  const path = serialized
    ? `/api/events/search?${serialized}`
    : "/api/events/search";
  const agent = request(createApp()).get(path);

  if (token) {
    agent.set("Cookie", `session=${token}`);
  }

  return agent;
}

describe("GET /api/events/search range filters", () => {
  it("includes the event starting exactly at from and excludes one 1 ms before", async () => {
    const { token } = await createSessionFixture("USER");
    const before = await seedEvent(at(-1), { eventCode: "FROM-BEFORE" });
    const exact = await seedEvent(at(0), { eventCode: "FROM-EXACT" });
    const later = await seedEvent(at(30 * MINUTE_MS), { eventCode: "FROM-LATER" });

    const response = await searchEvents({ from: BASE_START }, token);

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual([
      exact.id,
      later.id,
    ]);
    expect(
      response.body.events.map((event: { id: string }) => event.id),
    ).not.toContain(before.id);
  });

  it("excludes the event starting exactly at to and includes one 1 ms before", async () => {
    const { token } = await createSessionFixture("USER");
    const to = "2030-06-01T20:00:00+05:30"; // BASE_START + 30 minutes
    const early = await seedEvent(at(-HOUR_MS), { eventCode: "TO-EARLY" });
    const lastIncluded = await seedEvent(at(30 * MINUTE_MS - 1), {
      eventCode: "TO-LAST-INCLUDED",
    });
    const exact = await seedEvent(at(30 * MINUTE_MS), { eventCode: "TO-EXACT" });

    const response = await searchEvents({ to }, token);

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual([
      early.id,
      lastIncluded.id,
    ]);
    expect(
      response.body.events.map((event: { id: string }) => event.id),
    ).not.toContain(exact.id);
  });

  it("resolves from and to against absolute instants, not the local clock", async () => {
    const { token } = await createSessionFixture("USER");
    // Same instant as BASE_START, written in -05:00.
    const sameInstantOtherOffset = "2030-06-01T09:00:00-05:00";
    const event = await seedEvent(at(0), { eventCode: "OFFSET-EVENT" });

    const included = await searchEvents(
      { from: sameInstantOtherOffset, to: "2030-06-01T09:00:00.001-05:00" },
      token,
    );
    expect(included.status).toBe(200);
    expect(included.body.events.map((item: { id: string }) => item.id)).toEqual([
      event.id,
    ]);

    const excluded = await searchEvents(
      { from: "2030-06-01T19:30:00.001+05:30" },
      token,
    );
    expect(excluded.status).toBe(200);
    expect(excluded.body.events).toEqual([]);
  });

  it("includes the event priced exactly at minPriceMinor and excludes 1 unit below", async () => {
    const { token } = await createSessionFixture("USER");
    const below = await seedEvent(at(10 * MINUTE_MS), {
      eventCode: "PRICE-BELOW-MIN",
      ticketPriceMinor: 9_999,
    });
    const boundary = await seedEvent(at(20 * MINUTE_MS), {
      eventCode: "PRICE-AT-MIN",
      ticketPriceMinor: 10_000,
    });
    const above = await seedEvent(at(30 * MINUTE_MS), {
      eventCode: "PRICE-ABOVE-MIN",
      ticketPriceMinor: 10_001,
    });

    const response = await searchEvents({ minPriceMinor: "10000" }, token);

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual([
      boundary.id,
      above.id,
    ]);
    expect(
      response.body.events.map((event: { id: string }) => event.id),
    ).not.toContain(below.id);
  });

  it("includes the event priced exactly at maxPriceMinor and excludes 1 unit above", async () => {
    const { token } = await createSessionFixture("USER");
    const below = await seedEvent(at(10 * MINUTE_MS), {
      eventCode: "PRICE-BELOW-MAX",
      ticketPriceMinor: 9_999,
    });
    const boundary = await seedEvent(at(20 * MINUTE_MS), {
      eventCode: "PRICE-AT-MAX",
      ticketPriceMinor: 10_000,
    });
    const above = await seedEvent(at(30 * MINUTE_MS), {
      eventCode: "PRICE-ABOVE-MAX",
      ticketPriceMinor: 10_001,
    });

    const response = await searchEvents({ maxPriceMinor: "10000" }, token);

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual([
      below.id,
      boundary.id,
    ]);
    expect(
      response.body.events.map((event: { id: string }) => event.id),
    ).not.toContain(above.id);
  });

  it("combines date, price, name, venue, and category filters with AND", async () => {
    const { token } = await createSessionFixture("USER");
    const windowFrom = "2030-06-01T18:30:00+05:30"; // BASE_START - 1 hour
    const windowTo = "2030-06-01T21:30:00+05:30"; // BASE_START + 2 hours
    const matching = await seedEvent(at(HOUR_MS), {
      eventCode: "AND-MATCH",
      name: "Spring Gala",
      venue: "Grand Hall",
      category: "Concert",
      ticketPriceMinor: 15_000,
    });
    await seedEvent(at(HOUR_MS + 10 * MINUTE_MS), {
      eventCode: "AND-WRONG-CATEGORY",
      name: "Spring Gala",
      venue: "Grand Hall",
      category: "Theatre",
      ticketPriceMinor: 15_000,
    });
    await seedEvent(new Date("2030-06-01T18:00:00+05:30"), {
      eventCode: "AND-TOO-EARLY",
      name: "Spring Gala",
      venue: "Grand Hall",
      category: "Concert",
      ticketPriceMinor: 15_000,
    });
    await seedEvent(at(3 * HOUR_MS), {
      eventCode: "AND-TOO-LATE",
      name: "Spring Gala",
      venue: "Grand Hall",
      category: "Concert",
      ticketPriceMinor: 15_000,
    });
    await seedEvent(at(HOUR_MS + 20 * MINUTE_MS), {
      eventCode: "AND-TOO-CHEAP",
      name: "Spring Gala",
      venue: "Grand Hall",
      category: "Concert",
      ticketPriceMinor: 9_999,
    });
    await seedEvent(at(HOUR_MS + 30 * MINUTE_MS), {
      eventCode: "AND-TOO-EXPENSIVE",
      name: "Spring Gala",
      venue: "Grand Hall",
      category: "Concert",
      ticketPriceMinor: 20_001,
    });

    const response = await searchEvents(
      {
        from: windowFrom,
        to: windowTo,
        minPriceMinor: "10000",
        maxPriceMinor: "20000",
        name: "spring",
        venue: "grand",
        category: "concert",
      },
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual([
      matching.id,
    ]);
  });

  it("returns an empty collection for a contradictory filter combination", async () => {
    const { token } = await createSessionFixture("USER");
    await seedEvent(at(HOUR_MS), {
      eventCode: "CONTRADICT-GALA",
      name: "Spring Gala",
      venue: "Grand Hall",
      category: "Concert",
      ticketPriceMinor: 15_000,
    });

    const response = await searchEvents(
      {
        from: "2030-06-01T18:30:00+05:30",
        to: "2030-06-01T21:30:00+05:30",
        minPriceMinor: "10000",
        maxPriceMinor: "20000",
        category: "Market",
      },
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ events: [] });
  });

  it.each<[string, Record<string, string>]>([
    [
      "a from later than to",
      { from: "2030-06-02T00:00:00Z", to: "2030-06-01T00:00:00Z" },
    ],
    [
      "a from equal to to",
      { from: BASE_START, to: BASE_START },
    ],
    [
      "a minPriceMinor greater than maxPriceMinor",
      { minPriceMinor: "20000", maxPriceMinor: "10000" },
    ],
    ["a negative minPriceMinor", { minPriceMinor: "-100" }],
    ["a fractional price", { minPriceMinor: "99.5" }],
    ["a non-numeric price", { minPriceMinor: "cheap" }],
    ["a minPriceMinor above the PostgreSQL integer maximum", { minPriceMinor: "2147483648" }],
    ["a maxPriceMinor above the PostgreSQL integer maximum", { maxPriceMinor: "2147483648" }],
    ["a from without an offset", { from: "2030-06-01T19:30:00" }],
    ["a to without an offset", { to: "2030-06-01T19:30:00" }],
    ["a date-only from", { from: "2030-06-01" }],
  ])("rejects %s", async (_label, query) => {
    const { token } = await createSessionFixture("USER");

    const response = await searchEvents(query, token);

    expect(response.status).toBe(400);
    expect(response.body).toEqual(VALIDATION_ERROR);
  });

  it("returns an empty collection when no upcoming event falls inside the window", async () => {
    const { token } = await createSessionFixture("USER");
    await seedEvent(at(0), { eventCode: "OUTSIDE-WINDOW" });

    const response = await searchEvents(
      {
        from: "2030-06-01T23:30:00+05:30",
        to: "2030-06-02T00:30:00+05:30",
      },
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ events: [] });
  });

  it("excludes archived and started events that fall inside the window", async () => {
    const { token } = await createSessionFixture("USER");
    const upcoming = await seedEvent(new Date(Date.now() + 2 * HOUR_MS), {
      eventCode: "WINDOW-UPCOMING",
    });
    await seedEvent(new Date(Date.now() + 2 * HOUR_MS), {
      eventCode: "WINDOW-ARCHIVED",
      deletedAt: new Date(),
    });
    await seedEvent(new Date(Date.now() - HOUR_MS), {
      eventCode: "WINDOW-STARTED",
    });

    const response = await searchEvents(
      {
        from: new Date(Date.now() - 2 * HOUR_MS).toISOString(),
        to: new Date(Date.now() + 3 * HOUR_MS).toISOString(),
      },
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual([
      upcoming.id,
    ]);
  });

  it("orders filtered results by start time and then id", async () => {
    const { token } = await createSessionFixture("USER");
    // Inserted later-start-first so the assertion cannot pass on insertion order.
    const later = await seedEvent(at(2 * HOUR_MS), {
      eventCode: "ORDER-LATER",
      name: "Spring Gala",
      ticketPriceMinor: 15_000,
    });
    const earlier = await seedEvent(at(HOUR_MS), {
      eventCode: "ORDER-EARLIER",
      name: "Spring Gala",
      ticketPriceMinor: 15_000,
    });

    const response = await searchEvents(
      { from: "2030-06-01T18:30:00+05:30", minPriceMinor: "15000" },
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body.events.map((event: { id: string }) => event.id)).toEqual([
      earlier.id,
      later.id,
    ]);
  });

  it("treats blank range filters as absent", async () => {
    const { token } = await createSessionFixture("USER");
    await seedEvent(at(HOUR_MS), { eventCode: "BLANK-PARITY" });

    const listed = await request(createApp())
      .get("/api/events")
      .set("Cookie", `session=${token}`);
    const searched = await searchEvents(
      { from: "", to: "", minPriceMinor: "", maxPriceMinor: "" },
      token,
    );

    expect(searched.status).toBe(200);
    expect(searched.body).toEqual(listed.body);
  });

  it("returns an empty collection when the window ends before now", async () => {
    const { token } = await createSessionFixture("USER");
    await seedEvent(new Date(Date.now() + 2 * HOUR_MS), {
      eventCode: "AFTER-WINDOW",
    });

    const response = await searchEvents(
      { to: new Date(Date.now() + HOUR_MS).toISOString() },
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ events: [] });
  });

  it("treats equal price bounds as an exact price and zero as a real bound", async () => {
    const { token } = await createSessionFixture("USER");
    const free = await seedEvent(at(10 * MINUTE_MS), {
      eventCode: "PRICE-FREE",
      ticketPriceMinor: 0,
    });
    const paid = await seedEvent(at(20 * MINUTE_MS), {
      eventCode: "PRICE-PAID",
      ticketPriceMinor: 15_000,
    });

    const exact = await searchEvents(
      { minPriceMinor: "15000", maxPriceMinor: "15000" },
      token,
    );
    expect(exact.status).toBe(200);
    expect(exact.body.events.map((event: { id: string }) => event.id)).toEqual([
      paid.id,
    ]);

    const zero = await searchEvents({ maxPriceMinor: "0" }, token);
    expect(zero.status).toBe(200);
    expect(zero.body.events.map((event: { id: string }) => event.id)).toEqual([
      free.id,
    ]);

    const fromZero = await searchEvents({ minPriceMinor: "0" }, token);
    expect(fromZero.body.events.map((event: { id: string }) => event.id)).toEqual([
      free.id,
      paid.id,
    ]);
  });

  it("rejects unauthenticated access", async () => {
    const response = await searchEvents({ minPriceMinor: "10000" });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Authentication required." },
    });
  });
});
