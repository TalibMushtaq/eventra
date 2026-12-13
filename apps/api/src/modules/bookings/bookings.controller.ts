import type { PublicBookingHistory } from "@app/contracts";
import type { Request, Response } from "express";
import { AppError } from "../../errors/app-error.js";
import type { AuthContext } from "../auth/auth-context.js";
import type { BookingHistoryRow } from "./bookings.repository.js";
import type { BookingsService } from "./bookings.service.js";

/**
 * Serialize the stored total as a decimal string; BigInt cannot cross JSON.
 *
 * Price fields come from the booking, never the event, so a later price edit
 * cannot rewrite history. Event metadata is current by design.
 */
function toPublicBookingHistory(row: BookingHistoryRow): PublicBookingHistory {
  return {
    id: row.id,
    eventId: row.eventId,
    // The API speaks "tickets"; the column and domain keep ticketCount.
    tickets: row.ticketCount,
    unitPriceMinor: row.unitPriceMinor,
    totalPriceMinor: row.totalPriceMinor.toString(),
    status: row.status,
    bookedAt: row.bookedAt.toISOString(),
    event: {
      eventCode: row.event.eventCode,
      name: row.event.name,
      venue: row.event.venue,
      category: row.event.category,
      startsAt: row.event.startsAt.toISOString(),
    },
  };
}

/** The router already requires a session; this narrows and returns it. */
function assertAuthenticated(request: Request): AuthContext {
  if (!request.auth) {
    throw AppError.unauthorized("UNAUTHENTICATED", "Authentication required.");
  }

  return request.auth;
}

export function createBookingsController(bookingsService: BookingsService) {
  return {
    async listMine(request: Request, response: Response): Promise<void> {
      const auth = assertAuthenticated(request);

      const bookings = await bookingsService.listBookingsForUser(auth.userId);

      response.status(200).json({
        bookings: bookings.map(toPublicBookingHistory),
      });
    },
  };
}

export type BookingsController = ReturnType<typeof createBookingsController>;
