import type { PublicBookingHistory } from "@app/contracts";
import { describe, expect, it } from "vitest";
import {
  BOOKING_FILTERS,
  filterBookings,
  isCancellable,
  isCancelled,
  isPast,
  isUpcoming,
} from "../booking-filters";

// Fixed clock so "future" and "past" do not depend on when the suite runs.
const NOW = Date.parse("2026-12-13T12:00:00.000Z");

function makeBooking({
  id = "11111111-1111-4111-8111-111111111111",
  status = "CONFIRMED",
  startsAt = "2026-12-20T20:00:00.000Z",
  bookedAt = "2026-12-01T10:00:00.000Z",
}: {
  id?: string;
  status?: PublicBookingHistory["status"];
  startsAt?: string;
  bookedAt?: string;
} = {}): PublicBookingHistory {
  return {
    id,
    eventId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    tickets: 2,
    unitPriceMinor: 50_000,
    totalPriceMinor: "100000",
    status,
    bookedAt,
    event: {
      eventCode: "EVT-TEST-01",
      name: "Test Event",
      venue: "Test Venue",
      category: "Concert",
      startsAt,
    },
  };
}

const futureConfirmed = makeBooking({
  id: "00000000-0000-4000-8000-000000000001",
});

const pastConfirmed = makeBooking({
  id: "00000000-0000-4000-8000-000000000002",
  startsAt: "2026-01-10T20:00:00.000Z",
});

const futureCancelled = makeBooking({
  id: "00000000-0000-4000-8000-000000000003",
  status: "CANCELLED",
});

const pastCancelled = makeBooking({
  id: "00000000-0000-4000-8000-000000000004",
  status: "CANCELLED",
  startsAt: "2025-12-01T20:00:00.000Z",
});

const ids = (bookings: PublicBookingHistory[]): string[] =>
  bookings.map((booking) => booking.id);

describe("booking filters", () => {
  it("offers All, Upcoming, Past and Cancelled labels", () => {
    expect(BOOKING_FILTERS.map((option) => option.value)).toEqual([
      "all",
      "upcoming",
      "past",
      "cancelled",
    ]);
    expect(BOOKING_FILTERS.map((option) => option.label)).toEqual([
      "All",
      "Upcoming",
      "Past",
      "Cancelled",
    ]);
  });

  it("classifies a confirmed future booking as upcoming and cancellable", () => {
    expect(isCancelled(futureConfirmed)).toBe(false);
    expect(isUpcoming(futureConfirmed, NOW)).toBe(true);
    expect(isPast(futureConfirmed, NOW)).toBe(false);
    expect(isCancellable(futureConfirmed, NOW)).toBe(true);
  });

  it("classifies a confirmed started booking as past and not cancellable", () => {
    expect(isCancelled(pastConfirmed)).toBe(false);
    expect(isUpcoming(pastConfirmed, NOW)).toBe(false);
    expect(isPast(pastConfirmed, NOW)).toBe(true);
    expect(isCancellable(pastConfirmed, NOW)).toBe(false);
  });

  it("does not treat a cancelled future booking as upcoming or past", () => {
    expect(isCancelled(futureCancelled)).toBe(true);
    expect(isUpcoming(futureCancelled, NOW)).toBe(false);
    expect(isPast(futureCancelled, NOW)).toBe(false);
    expect(isCancellable(futureCancelled, NOW)).toBe(false);
  });

  it("keeps a cancelled started booking in both Past and Cancelled", () => {
    expect(isCancelled(pastCancelled)).toBe(true);
    expect(isPast(pastCancelled, NOW)).toBe(true);
    expect(isUpcoming(pastCancelled, NOW)).toBe(false);
    expect(isCancellable(pastCancelled, NOW)).toBe(false);
  });

  it("treats an event starting exactly now as started", () => {
    const startingNow = makeBooking({ startsAt: new Date(NOW).toISOString() });

    expect(isPast(startingNow, NOW)).toBe(true);
    expect(isUpcoming(startingNow, NOW)).toBe(false);
    expect(isCancellable(startingNow, NOW)).toBe(false);
  });

  it("returns every booking in server order for All", () => {
    const serverOrder = [
      pastCancelled,
      futureConfirmed,
      pastConfirmed,
      futureCancelled,
    ];

    expect(ids(filterBookings(serverOrder, "all", NOW))).toEqual(
      ids(serverOrder),
    );
    expect(ids(serverOrder)).toEqual([
      pastCancelled.id,
      futureConfirmed.id,
      pastConfirmed.id,
      futureCancelled.id,
    ]);
  });

  it("filters Upcoming to confirmed events that have not started", () => {
    expect(
      ids(
        filterBookings(
          [futureConfirmed, pastConfirmed, futureCancelled, pastCancelled],
          "upcoming",
          NOW,
        ),
      ),
    ).toEqual([futureConfirmed.id]);
  });

  it("filters Past by start time regardless of booking status", () => {
    expect(
      ids(
        filterBookings(
          [futureConfirmed, pastConfirmed, futureCancelled, pastCancelled],
          "past",
          NOW,
        ),
      ),
    ).toEqual([pastConfirmed.id, pastCancelled.id]);
  });

  it("filters Cancelled by status regardless of date, overlapping Past", () => {
    const bookings = [
      futureConfirmed,
      pastConfirmed,
      futureCancelled,
      pastCancelled,
    ];

    const cancelled = filterBookings(bookings, "cancelled", NOW);

    expect(ids(cancelled)).toEqual([futureCancelled.id, pastCancelled.id]);
    expect(ids(filterBookings(bookings, "past", NOW))).toContain(
      pastCancelled.id,
    );
  });
});
