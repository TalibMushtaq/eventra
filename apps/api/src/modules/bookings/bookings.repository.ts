import { Prisma, type Booking, type Event, type PrismaClient } from "@prisma/client";
import {
  createEventQueries,
  type EventQueries,
} from "../events/events.repository.js";

type TransactionClient = Prisma.TransactionClient;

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

function createBookingQueries(db: TransactionClient) {
  return {
    async findBookingById(id: string): Promise<Booking | null> {
      return db.booking.findUnique({ where: { id } });
    },

    /**
     * Lock the booking row for the rest of the transaction.
     *
     * Callers lock the event first, so every cancellation takes locks in the
     * same order and two cancellations cannot deadlock each other.
     */
    async lockBookingForUpdate(id: string): Promise<void> {
      await db.$queryRaw`SELECT id FROM "Booking" WHERE id = ${id}::uuid FOR UPDATE`;
    },

    /** Conditional update; the affected count is the concurrency guard. */
    async cancelConfirmedBooking(
      id: string,
      userId: string,
      cancelledAt: Date,
    ): Promise<number> {
      const result = await db.booking.updateMany({
        where: { id, userId, status: "CONFIRMED" },
        data: { status: "CANCELLED", cancelledAt },
      });

      return result.count;
    },

    async restoreSeats(eventId: string, ticketCount: number): Promise<Event> {
      // Capacity and the stored prices stay untouched; only availability is
      // restored by the quantity that was originally sold.
      return db.event.update({
        where: { id: eventId },
        data: { seatsAvailable: { increment: ticketCount } },
      });
    },
  };
}

export type BookingQueries = ReturnType<typeof createBookingQueries>;

export interface BookingTransaction {
  bookings: BookingQueries;
  events: EventQueries;
}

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

    /**
     * Run cancellation against one transaction client that owns both the event
     * and booking query facades, so the locks and both writes share the same
     * transaction and isolation level as the rest of the app.
     */
    async transaction<T>(
      work: (tx: BookingTransaction) => Promise<T>,
    ): Promise<T> {
      return prisma.$transaction(
        (client) =>
          work({
            bookings: createBookingQueries(client),
            events: createEventQueries(client),
          }),
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      );
    },
  };
}

export type BookingsRepository = ReturnType<typeof createBookingsRepository>;
