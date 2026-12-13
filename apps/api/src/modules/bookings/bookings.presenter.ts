import type { PublicBooking, PublicBookingHistory } from "@app/contracts";
import type { Booking } from "@prisma/client";
import type { BookingHistoryRow } from "./bookings.repository.js";

/** Columns both booking payloads expose; the stored snapshot is the source. */
type BookingAmounts = Pick<
  Booking,
  | "id"
  | "eventId"
  | "ticketCount"
  | "unitPriceMinor"
  | "totalPriceMinor"
  | "status"
  | "bookedAt"
>;

/** Serialize the stored total as a decimal string; BigInt cannot cross JSON. */
export function toPublicBooking(booking: BookingAmounts): PublicBooking {
  return {
    id: booking.id,
    eventId: booking.eventId,
    // The API speaks "tickets"; the column and domain keep ticketCount.
    tickets: booking.ticketCount,
    unitPriceMinor: booking.unitPriceMinor,
    totalPriceMinor: booking.totalPriceMinor.toString(),
    status: booking.status,
    bookedAt: booking.bookedAt.toISOString(),
  };
}

/**
 * History adds current event metadata, never the event's current price.
 *
 * Past and archived events are unreachable through discovery, so the summary
 * is what keeps those purchases readable; the money stays as it was paid.
 */
export function toPublicBookingHistory(
  row: BookingHistoryRow,
): PublicBookingHistory {
  return {
    ...toPublicBooking(row),
    event: {
      eventCode: row.event.eventCode,
      name: row.event.name,
      venue: row.event.venue,
      category: row.event.category,
      startsAt: row.event.startsAt.toISOString(),
    },
  };
}
