import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../endpoints.ts";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Minimal wire-valid fixtures: the strict contract schemas reject anything
// extra, so these also prove the endpoint parsers run against real shapes.
const event = {
  id: "123e4567-e89b-42d3-a456-426614174000",
  eventCode: "WINTER-JAZZ-2026",
  name: "Winter Jazz",
  venue: "Blue Hall",
  category: "Music",
  startsAt: "2026-02-01T19:00:00.000Z",
  ticketPriceMinor: 2500,
  capacity: 100,
  seatsAvailable: 98,
  description: null,
  coverImageUrl: null,
  galleryImageUrls: [],
  latitude: null,
  longitude: null,
};

const booking = {
  id: "223e4567-e89b-42d3-a456-426614174001",
  eventId: event.id,
  tickets: 2,
  unitPriceMinor: 2500,
  totalPriceMinor: "5000",
  status: "CONFIRMED",
  bookedAt: "2026-01-05T10:00:00.000Z",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api.events.search", () => {
  it("serializes filters in a stable order and omits blank values", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ events: [event] }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await api.events.search({
      name: "  Winter Jazz  ",
      venue: "",
      category: undefined,
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-03-01T00:00:00.000Z",
      minPriceMinor: 0,
      maxPriceMinor: 5000,
    });

    expect(result.events).toEqual([event]);

    const [url] = fetchMock.mock.calls[0] as [string];
    const parsed = new URL(url, "http://localhost");

    expect(parsed.pathname).toBe("/api/events/search");
    expect([...parsed.searchParams.entries()]).toEqual([
      ["name", "Winter Jazz"],
      ["from", "2026-01-01T00:00:00.000Z"],
      ["to", "2026-03-01T00:00:00.000Z"],
      ["minPriceMinor", "0"],
      ["maxPriceMinor", "5000"],
    ]);
  });

  it("omits the query string when every filter is blank", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ events: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await api.events.search({ name: "   ", venue: "" });

    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe("/api/events/search");
  });
});

describe("endpoint paths", () => {
  it("targets the documented paths and methods", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ event }))
      .mockResolvedValueOnce(jsonResponse({ booking }))
      .mockResolvedValueOnce(jsonResponse({ event }))
      .mockResolvedValueOnce(jsonResponse({ booking }));
    vi.stubGlobal("fetch", fetchMock);

    const found = await api.events.get(event.id);
    const booked = await api.events.book(event.id, { tickets: 2 });
    await api.events.addSeats(event.id, { seats: 5 });
    await api.bookings.cancel(booking.id);

    expect(found).toEqual({ event });
    expect(booked).toEqual({ booking });

    const calls = fetchMock.mock.calls as [string, RequestInit][];

    expect(calls[0][0]).toBe(`/api/events/${event.id}`);
    expect(calls[0][1].method ?? "GET").toBe("GET");

    expect(calls[1][0]).toBe(`/api/events/${event.id}/book`);
    expect(calls[1][1].method).toBe("POST");
    expect(JSON.parse(calls[1][1].body as string)).toEqual({ tickets: 2 });

    expect(calls[2][0]).toBe(`/api/events/${event.id}/add-seats`);
    expect(calls[2][1].method).toBe("POST");
    expect(JSON.parse(calls[2][1].body as string)).toEqual({ seats: 5 });

    expect(calls[3][0]).toBe(`/api/bookings/${booking.id}/cancel`);
    expect(calls[3][1].method).toBe("POST");
  });

  it("rejects responses that do not satisfy the contract", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({ event: { ...event, seatsAvailable: "many" } }),
      ),
    );

    await expect(api.events.get(event.id)).rejects.toThrow();
  });
});
