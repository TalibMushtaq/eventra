import type { PublicBookingHistory } from "@app/contracts";

/**
 * Client-side history views. The API returns one ordered list, so the page
 * derives these without another request or a second source of truth.
 */
export type BookingFilter = "all" | "upcoming" | "past" | "cancelled";

export const BOOKING_FILTERS: readonly {
  value: BookingFilter;
  label: string;
}[] = [
  { value: "all", label: "All" },
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
  { value: "cancelled", label: "Cancelled" },
];

export function isCancelled(booking: PublicBookingHistory): boolean {
  return booking.status === "CANCELLED";
}

// "Upcoming" is a booking that can still be attended: confirmed and not yet
// started. A cancelled future booking is history, not something to look
// forward to.
export function isUpcoming(
  booking: PublicBookingHistory,
  now: number,
): boolean {
  return (
    booking.status === "CONFIRMED" &&
    Date.parse(booking.event.startsAt) > now
  );
}

/**
 * Past is about the event's start instant, not the booking's status, so a
 * cancelled booking keeps showing where its event used to sit in time. That
 * intentionally overlaps with the Cancelled filter.
 */
export function isPast(booking: PublicBookingHistory, now: number): boolean {
  return Date.parse(booking.event.startsAt) <= now;
}

// The API rejects cancellation once an event has started, so the UI must not
// offer the action either. A cancelled booking has nothing left to cancel.
export function isCancellable(
  booking: PublicBookingHistory,
  now: number,
): boolean {
  return (
    booking.status === "CONFIRMED" &&
    Date.parse(booking.event.startsAt) > now
  );
}

/**
 * Filters in the server's order (newest booking first). Returns a new array so
 * callers cannot accidentally mutate the hook's snapshot.
 */
export function filterBookings(
  bookings: PublicBookingHistory[],
  filter: BookingFilter,
  now: number,
): PublicBookingHistory[] {
  switch (filter) {
    case "upcoming":
      return bookings.filter((booking) => isUpcoming(booking, now));
    case "past":
      return bookings.filter((booking) => isPast(booking, now));
    case "cancelled":
      return bookings.filter(isCancelled);
    case "all":
      return [...bookings];
  }
}
