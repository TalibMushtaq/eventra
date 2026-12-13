import type { Booking } from "@prisma/client";
import { EventAlreadyStartedError } from "../events/events.errors.js";
import {
  BookingAlreadyCancelledError,
  BookingNotFoundError,
  BookingNotOwnedError,
} from "./bookings.errors.js";
import type { BookingHistoryRow, BookingsRepository } from "./bookings.repository.js";

export function createBookingsService(bookingsRepository: BookingsRepository) {
  return {
    async listBookingsForUser(userId: string): Promise<BookingHistoryRow[]> {
      // Identity comes from the authenticated session, never from a parameter,
      // and every status and event lifecycle stays visible.
      return bookingsRepository.findBookingsByUser(userId);
    },

    async cancelBooking(bookingId: string, userId: string): Promise<Booking> {
      return bookingsRepository.transaction(async ({ bookings, events }) => {
        // Read once without locks only to resolve the immutable event id.
        const found = await bookings.findBookingById(bookingId);

        if (!found) {
          throw new BookingNotFoundError();
        }

        // Consistent lock order everywhere: event first, then booking, so a
        // cancellation cannot deadlock against creation or another cancel.
        const event = await events.findLockedActiveEvent(found.eventId);
        await bookings.lockBookingForUpdate(bookingId);

        // Re-read under the locks; only this state may be trusted.
        const booking = await bookings.findBookingById(bookingId);

        if (!booking) {
          throw new BookingNotFoundError();
        }

        if (booking.userId !== userId) {
          throw new BookingNotOwnedError();
        }

        // Database clock after the locks: waiting counts against eligibility.
        const cancelledAt = await events.readDatabaseClock();

        if (booking.status !== "CONFIRMED") {
          throw new BookingAlreadyCancelledError();
        }

        // Equality with the start instant closes cancellation.
        if (event.startsAt.getTime() <= cancelledAt.getTime()) {
          throw new EventAlreadyStartedError("Started events cannot be cancelled.");
        }

        const affected = await bookings.cancelConfirmedBooking(
          bookingId,
          userId,
          cancelledAt,
        );

        if (affected !== 1) {
          // Unreachable while the row is locked; fail loudly as an unexpected
          // error instead of disguising a broken guard as a user conflict.
          throw new Error("Booking status changed before cancellation.");
        }

        // Same transaction: a failed restoration rolls the cancellation back.
        await bookings.restoreSeats(booking.eventId, booking.ticketCount);

        const cancelled = await bookings.findBookingById(bookingId);

        if (!cancelled || cancelled.status !== "CANCELLED") {
          // Same unreachable guard as above, on the row we are about to return.
          throw new Error("Booking status changed before cancellation.");
        }

        return cancelled;
      });
    },
  };
}

export type BookingsService = ReturnType<typeof createBookingsService>;
