import type { PublicBooking } from "@app/contracts";
import type { Booking } from "@prisma/client";
import type { Request, Response } from "express";
import { AppError } from "../../errors/app-error.js";
import type { AuthContext } from "../auth/auth-context.js";
import type { BookingsService } from "./bookings.service.js";

/** Serialize the stored total as a decimal string; BigInt cannot cross JSON. */
function toPublicBooking(booking: Booking): PublicBooking {
  return {
    id: booking.id,
    eventId: booking.eventId,
    // The API speaks "tickets"; the column and domain keep ticketCount.
    tickets: booking.ticketCount,
    unitPriceMinor: booking.unitPriceMinor,
    // Snapshot from the row, never the event's current price.
    totalPriceMinor: booking.totalPriceMinor.toString(),
    status: booking.status,
    bookedAt: booking.bookedAt.toISOString(),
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

      response.status(200).json({ bookings: bookings.map(toPublicBooking) });
    },
  };
}

export type BookingsController = ReturnType<typeof createBookingsController>;
