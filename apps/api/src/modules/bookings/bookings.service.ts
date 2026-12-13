import type { BookingHistoryRow, BookingsRepository } from "./bookings.repository.js";

export function createBookingsService(bookingsRepository: BookingsRepository) {
  return {
    async listBookingsForUser(userId: string): Promise<BookingHistoryRow[]> {
      // Identity comes from the authenticated session, never from a parameter,
      // and every status and event lifecycle stays visible.
      return bookingsRepository.findBookingsByUser(userId);
    },
  };
}

export type BookingsService = ReturnType<typeof createBookingsService>;
