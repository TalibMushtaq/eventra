import { POSTGRES_INTEGER_MAX, type CreateEventInput, type SearchEventsQuery, type UpdateEventInput } from "@app/contracts";
import type { Booking, Event } from "@prisma/client";
import {
  EventAlreadyStartedError,
  EventHasConfirmedBookingsError,
  EventNotFoundError,
  InsufficientSeatsError,
  SeatCapacityOverflowError,
} from "./events.errors.js";
import type { EventQueries, EventsRepository } from "./events.repository.js";

/**
 * Run `work` on an event that exists and is not archived, with its row locked.
 *
 * The lock is taken before the read so concurrent mutations queue, and so
 * future booking transactions contend on the same row.
 */
function withLockedEvent<T>(
  eventsRepository: EventsRepository,
  eventId: string,
  work: (event: Event, tx: EventQueries) => Promise<T>,
): Promise<T> {
  return eventsRepository.transaction(async (tx) => {
    await tx.lockEventForUpdate(eventId);

    const event = await tx.findEventById(eventId);

    // Archived rows are treated as gone: their codes stay reserved, but they
    // are not addressable through the API.
    if (!event || event.deletedAt !== null) {
      throw new EventNotFoundError();
    }

    return work(event, tx);
  });
}

export function createEventsService(eventsRepository: EventsRepository) {
  return {
    async createEvent(input: CreateEventInput): Promise<Event> {
      return eventsRepository.createEvent({
        eventCode: input.eventCode,
        name: input.name,
        venue: input.venue,
        category: input.category,
        // The contract guarantees an offset, so this resolves to an absolute
        // instant rather than the server's local interpretation.
        startsAt: new Date(input.startsAt),
        ticketPriceMinor: input.ticketPriceMinor,
        capacity: input.capacity,
        // Availability is derived here, never accepted from the client, so a
        // new event always starts with every seat free.
        seatsAvailable: input.capacity,
      });
    },

    async listUpcomingEvents(): Promise<Event[]> {
      // Read the clock once per request so one response is grouped around a
      // single instant; the repository compares with a strict greater-than,
      // so an event at that exact instant counts as started.
      return eventsRepository.findUpcomingEvents(new Date());
    },

    async searchEvents(filters: SearchEventsQuery): Promise<Event[]> {
      // Search is the upcoming list with optional predicates, so it inherits
      // the same clock, exclusions, and ordering. Timestamps become absolute
      // instants here, at the persistence boundary.
      return eventsRepository.findUpcomingEvents(new Date(), {
        name: filters.name,
        venue: filters.venue,
        category: filters.category,
        from: filters.from ? new Date(filters.from) : undefined,
        to: filters.to ? new Date(filters.to) : undefined,
        minPriceMinor: filters.minPriceMinor,
        maxPriceMinor: filters.maxPriceMinor,
      });
    },

    async updateEvent(eventId: string, input: UpdateEventInput): Promise<Event> {
      const startsAt = new Date(input.startsAt);

      return withLockedEvent(eventsRepository, eventId, async (event, tx) => {
        const now = Date.now();
        const startsAtChanged = startsAt.getTime() !== event.startsAt.getTime();

        // A started event must never return to discovery by moving its start
        // forward; edits that leave the start alone stay possible.
        if (
          startsAtChanged &&
          event.startsAt.getTime() <= now &&
          startsAt.getTime() > now
        ) {
          throw new EventAlreadyStartedError();
        }

        // Moving the start after a confirmed sale would silently shift the
        // cancellation deadline, so refuse it while the event is upcoming too.
        if (startsAtChanged && (await tx.countConfirmedBookings(eventId)) > 0) {
          throw new EventHasConfirmedBookingsError();
        }

        return tx.updateEvent(eventId, {
          eventCode: input.eventCode,
          name: input.name,
          venue: input.venue,
          category: input.category,
          startsAt,
          ticketPriceMinor: input.ticketPriceMinor,
        });
      });
    },

    async addSeats(eventId: string, seats: number): Promise<Event> {
      return withLockedEvent(eventsRepository, eventId, async (event, tx) => {
        // Booking is closed once the event starts, so adding seats would only
        // grow counters nobody can spend.
        if (event.startsAt.getTime() <= Date.now()) {
          throw new EventAlreadyStartedError("Started events cannot accept more seats.");
        }

        // Evaluated under the lock so two additions cannot both pass the bound
        // and overflow the INTEGER columns.
        if (event.capacity > POSTGRES_INTEGER_MAX - seats) {
          throw new SeatCapacityOverflowError();
        }

        return tx.addSeats(eventId, seats);
      });
    },

    async archiveEvent(eventId: string): Promise<void> {
      await withLockedEvent(eventsRepository, eventId, async (_event, tx) => {
        // Any confirmed sale, including a historical one, keeps the event so
        // its bookings never point at an archived row. Cancelled bookings do
        // not block archival because nothing is owed for them.
        if ((await tx.countConfirmedBookings(eventId)) > 0) {
          throw new EventHasConfirmedBookingsError(
            "Events with confirmed bookings cannot be archived.",
          );
        }

        await tx.archiveEvent(eventId, new Date());
      });
    },

    async bookTickets(
      eventId: string,
      userId: string,
      ticketCount: number,
    ): Promise<Booking> {
      return eventsRepository.transaction(async (tx) => {
        // Lock before reading so a concurrent sale or admin change queues, and
        // re-read mutable state only after the lock is held.
        await tx.lockEventForUpdate(eventId);

        const event = await tx.findEventById(eventId);

        if (!event || event.deletedAt !== null) {
          throw new EventNotFoundError();
        }

        // Database time after the lock: waiting counts against eligibility.
        const bookedAt = await tx.readDatabaseClock();

        // Equality with the start instant means booking is closed.
        if (event.startsAt.getTime() <= bookedAt.getTime()) {
          throw new EventAlreadyStartedError("Started events cannot be booked.");
        }

        if (event.seatsAvailable < ticketCount) {
          throw new InsufficientSeatsError();
        }

        // Snapshot the price before writing; later edits must not rewrite it.
        const unitPriceMinor = event.ticketPriceMinor;
        const totalPriceMinor = BigInt(unitPriceMinor) * BigInt(ticketCount);

        // Both writes share this transaction, so a failed insert rolls the
        // decrement back and the inventory invariant survives.
        await tx.decrementSeats(eventId, ticketCount);

        return tx.createBooking({
          userId,
          eventId,
          ticketCount,
          unitPriceMinor,
          totalPriceMinor,
          status: "CONFIRMED",
          bookedAt,
        });
      });
    },
  };
}

export type EventsService = ReturnType<typeof createEventsService>;
