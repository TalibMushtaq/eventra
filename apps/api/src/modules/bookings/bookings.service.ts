import type { Booking } from "@prisma/client";
import type { BookingsRepository } from "./bookings.repository.js";

export function createBookingsService(bookingsRepository: BookingsRepository) {
  return {
    async listBookingsForUser(userId: string): Promise<Booking[]> {
      return bookingsRepository.findBookingsByUser(userId);
    },
  };
}

export type BookingsService = ReturnType<typeof createBookingsService>;
