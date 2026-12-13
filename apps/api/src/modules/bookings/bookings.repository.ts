import { Prisma, type PrismaClient } from "@prisma/client";

/**
 * History rows join the current event metadata but never the event's price:
 * the booking's own snapshot is the only money that was actually paid.
 */
export const bookingHistorySelect = {
  id: true,
  eventId: true,
  ticketCount: true,
  unitPriceMinor: true,
  totalPriceMinor: true,
  status: true,
  bookedAt: true,
  event: {
    select: {
      eventCode: true,
      name: true,
      venue: true,
      category: true,
      startsAt: true,
    },
  },
} satisfies Prisma.BookingSelect;

export type BookingHistoryRow = Prisma.BookingGetPayload<{
  select: typeof bookingHistorySelect;
}>;

export function createBookingsRepository(prisma: PrismaClient) {
  return {
    async findBookingsByUser(userId: string): Promise<BookingHistoryRow[]> {
      return prisma.booking.findMany({
        // Ownership is the only filter: confirmed and cancelled bookings for
        // past or archived events all belong in a personal history.
        where: { userId },
        // Newest first; the id tie-break keeps identical timestamps stable and
        // matches the (userId, bookedAt DESC, id) index.
        orderBy: [{ bookedAt: "desc" }, { id: "asc" }],
        select: bookingHistorySelect,
      });
    },
  };
}

export type BookingsRepository = ReturnType<typeof createBookingsRepository>;
