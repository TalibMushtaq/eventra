import { describe, expect, it } from "vitest";
import type { PublicEvent } from "@app/contracts";
import {
  EMPTY_ADMIN_FILTERS,
  adminCategories,
  filterAdminEvents,
} from "../admin-filters";

let nextId = 0;

function event(overrides: Partial<PublicEvent>): PublicEvent {
  nextId += 1;

  return {
    id: `00000000-0000-4000-8000-${String(nextId).padStart(12, "0")}`,
    eventCode: "EVT-001",
    name: "Jazz Night",
    venue: "The Blue Room, Mumbai",
    category: "Concert",
    startsAt: "2026-12-19T20:00:00.000+05:30",
    ticketPriceMinor: 125_000,
    capacity: 240,
    seatsAvailable: 42,
    description: null,
    coverImageUrl: null,
    galleryImageUrls: [],
    latitude: null,
    longitude: null,
    ...overrides,
  };
}

const jazz = event({ eventCode: "EVT-JAZZ", category: "Concert" });
const gallery = event({
  eventCode: "ART-02",
  name: "Gallery Walk",
  venue: "Lake Gallery, Pune",
  category: "Art",
  seatsAvailable: 0,
});
const theatre = event({
  eventCode: "THR-03",
  name: "Opening Night",
  venue: "Prithvi Theatre, Mumbai",
  category: "Theatre",
});
const events = [jazz, gallery, theatre];

describe("filterAdminEvents", () => {
  it("matches the query across name, code and venue, ignoring case", () => {
    expect(
      filterAdminEvents(events, { ...EMPTY_ADMIN_FILTERS, query: "gallery" }),
    ).toEqual([gallery]);

    expect(
      filterAdminEvents(events, { ...EMPTY_ADMIN_FILTERS, query: "evt-JAZZ" }),
    ).toEqual([jazz]);

    expect(
      filterAdminEvents(events, { ...EMPTY_ADMIN_FILTERS, query: "MUMBAI" }),
    ).toEqual([jazz, theatre]);
  });

  it("matches the category exactly and case-insensitively, not as a substring", () => {
    expect(
      filterAdminEvents(events, { ...EMPTY_ADMIN_FILTERS, category: "art" }),
    ).toEqual([gallery]);

    // "Conc" is not a category even though it starts one.
    expect(
      filterAdminEvents(events, { ...EMPTY_ADMIN_FILTERS, category: "Conc" }),
    ).toEqual([]);
  });

  it("combines query and category with AND", () => {
    expect(
      filterAdminEvents(events, { query: "mumbai", category: "Theatre" }),
    ).toEqual([theatre]);

    expect(
      filterAdminEvents(events, { query: "mumbai", category: "Art" }),
    ).toEqual([]);
  });

  it("treats blank values as no filter and keeps server order in a copy", () => {
    const result = filterAdminEvents(events, {
      query: "   ",
      category: "  ",
    });

    expect(result).toEqual(events);
    expect(result).not.toBe(events);
    expect(result.map((entry) => entry.eventCode)).toEqual([
      "EVT-JAZZ",
      "ART-02",
      "THR-03",
    ]);
  });

  it("ignores surrounding whitespace in active filters", () => {
    expect(
      filterAdminEvents(events, { query: "  jazz  ", category: " concert " }),
    ).toEqual([jazz]);
  });
});

describe("adminCategories", () => {
  it("returns unique trimmed categories in first-seen order", () => {
    expect(
      adminCategories([
        event({ category: "Concert" }),
        event({ category: " Theatre " }),
        event({ category: "concert" }),
        event({ category: "Art" }),
        event({ category: "  " }),
      ]),
    ).toEqual(["Concert", "Theatre", "Art"]);
  });

  it("returns no options for an empty catalogue", () => {
    expect(adminCategories([])).toEqual([]);
  });
});
