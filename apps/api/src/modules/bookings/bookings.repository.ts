import type { Booking, PrismaClient } from "@prisma/client";

export function createBookingsRepository(prisma: PrismaClient) {
  return {
    async findBookingsByUser(userId: string): Promise<Booking[]> {
      return prisma.booking.findMany({
        // Ownership is the only filter: confirmed and cancelled bookings for
        // past or archived events all belong in a personal history.
        where: { userId },
        // Newest first; the id tie-break keeps identical timestamps stable.
        orderBy: [{ bookedAt: "desc" }, { id: "asc" }],
      });
    },
  };
}

export type BookingsRepository = ReturnType<typeof createBookingsRepository>;
