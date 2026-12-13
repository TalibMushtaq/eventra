import { Prisma, type Booking, type Event, type PrismaClient } from "@prisma/client";
import { EventCodeInUseError, EventNotFoundError } from "./events.errors.js";

type TransactionClient = Prisma.TransactionClient;

export interface CreateEventData {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPriceMinor: number;
  capacity: number;
  seatsAvailable: number;
  description: string | null;
  coverImageUrl: string | null;
  galleryImageUrls: string[];
  latitude: number | null;
  longitude: number | null;
}

export interface UpdateEventData {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPriceMinor: number;
  // Omitted keys preserve the stored value; null or [] clears explicitly.
  description?: string | null;
  coverImageUrl?: string | null;
  galleryImageUrls?: string[];
  latitude?: number | null;
  longitude?: number | null;
}

export interface EventFilters {
  name?: string;
  venue?: string;
  category?: string;
  from?: Date;
  to?: Date;
  minPriceMinor?: number;
  maxPriceMinor?: number;
}

export interface CreateBookingData {
  userId: string;
  eventId: string;
  ticketCount: number;
  unitPriceMinor: number;
  totalPriceMinor: bigint;
  status: "CONFIRMED";
  bookedAt: Date;
}

/**
 * The unique index on eventCode is the source of truth for inserts and edits,
 * including codes still held by archived rows.
 */
function translatePersistenceError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new EventCodeInUseError();
  }

  throw error;
}

/**
 * Query facade bound to one transaction client.
 *
 * Exported so the bookings module can compose cancellation onto the same
 * transaction. Never call it with the root client: row locks would end with
 * the statement instead of spanning the work.
 */
export function createEventQueries(db: TransactionClient) {
  return {
    async createEvent(data: CreateEventData): Promise<Event> {
      try {
        return await db.event.create({ data });
      } catch (error) {
        translatePersistenceError(error);
      }
    },

    async updateEvent(id: string, data: UpdateEventData): Promise<Event> {
      try {
        return await db.event.update({ where: { id }, data });
      } catch (error) {
        translatePersistenceError(error);
      }
    },

    /**
     * Lock the event row, then read it under the lock.
     *
     * The lock is taken before the read so concurrent mutations queue, and so
     * future booking transactions contend on the same row. Archived rows are
     * treated as gone: their codes stay reserved, but they are not addressable
     * through the API.
     */
    async findLockedActiveEvent(id: string): Promise<Event> {
      await db.$queryRaw`SELECT id FROM "Event" WHERE id = ${id}::uuid FOR UPDATE`;

      const event = await db.event.findUnique({ where: { id } });

      if (!event || event.deletedAt !== null) {
        throw new EventNotFoundError();
      }

      return event;
    },

    async findActiveEventById(id: string): Promise<Event | null> {
      // Details are readable for past events; only archived rows are gone.
      return db.event.findFirst({ where: { id, deletedAt: null } });
    },

    async findUpcomingEvents(now: Date, filters: EventFilters = {}): Promise<Event[]> {
      const hasPriceBound =
        filters.minPriceMinor !== undefined || filters.maxPriceMinor !== undefined;

      return db.event.findMany({
        where: {
          // Archived rows are hidden but keep their code for history joins.
          // Availability is intentionally unfiltered: sold-out events still show.
          deletedAt: null,
          // One object so the upcoming rule and the requested window AND
          // together; Prisma ANDs gt/gte, making the later lower bound win.
          startsAt: {
            gt: now,
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lt: filters.to } : {}),
          },
          // Name and venue are substrings; category must match as a whole.
          ...(filters.name
            ? { name: { contains: filters.name, mode: "insensitive" as const } }
            : {}),
          ...(filters.venue
            ? { venue: { contains: filters.venue, mode: "insensitive" as const } }
            : {}),
          ...(filters.category
            ? { category: { equals: filters.category, mode: "insensitive" as const } }
            : {}),
          // Price bounds are inclusive, and zero is a real bound, so compare
          // against undefined rather than truthiness.
          ...(hasPriceBound
            ? {
                ticketPriceMinor: {
                  ...(filters.minPriceMinor !== undefined
                    ? { gte: filters.minPriceMinor }
                    : {}),
                  ...(filters.maxPriceMinor !== undefined
                    ? { lte: filters.maxPriceMinor }
                    : {}),
                },
              }
            : {}),
        },
        // Equal start instants fall back to id so paging and tests are stable.
        orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      });
    },

    async countConfirmedBookings(eventId: string): Promise<number> {
      return db.booking.count({ where: { eventId, status: "CONFIRMED" } });
    },

    async addSeats(id: string, seats: number): Promise<Event> {
      // Increment both counters atomically so they can never drift, and rely on
      // the caller's row lock for the overflow bound checked before this write.
      return db.event.update({
        where: { id },
        data: {
          capacity: { increment: seats },
          seatsAvailable: { increment: seats },
        },
      });
    },

    async archiveEvent(id: string, deletedAt: Date): Promise<Event> {
      // Soft delete: the row and its code stay so booking history and the
      // uniqueness guarantee survive; discovery filters on deletedAt.
      return db.event.update({ where: { id }, data: { deletedAt } });
    },

    async decrementSeats(id: string, ticketCount: number): Promise<Event> {
      // The caller holds the row lock and has already checked availability, so
      // a plain decrement cannot race. The check constraint still bounds it.
      return db.event.update({
        where: { id },
        data: { seatsAvailable: { decrement: ticketCount } },
      });
    },

    async createBooking(data: CreateBookingData): Promise<Booking> {
      return db.booking.create({ data });
    },

    async readDatabaseClock(): Promise<Date> {
      // Database time after the lock, so a request that waited cannot book an
      // event that started in the meantime, even if the app clock is wrong.
      const [row] = await db.$queryRaw<Array<{ now: Date }>>`
        SELECT clock_timestamp() AS now
      `;

      if (!row) {
        throw new Error("clock_timestamp() returned no row");
      }

      return row.now;
    },
  };
}

export type EventQueries = ReturnType<typeof createEventQueries>;

export function createEventsRepository(prisma: PrismaClient) {
  return {
    ...createEventQueries(prisma),

    /**
     * Bind the work to one transaction client so the row lock, the state read
     * under it, and the write all share the same transaction.
     */
    async transaction<T>(work: (tx: EventQueries) => Promise<T>): Promise<T> {
      return prisma.$transaction((client) => work(createEventQueries(client)), {
        // Pin the documented isolation level rather than inheriting whatever
        // the database default happens to be.
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      });
    },
  };
}

export type EventsRepository = ReturnType<typeof createEventsRepository>;
