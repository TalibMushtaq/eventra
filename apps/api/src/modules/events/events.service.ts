import type { CreateEventInput } from "@app/contracts";
import type { Event } from "@prisma/client";
import type { EventsRepository } from "./events.repository.js";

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
  };
}

export type EventsService = ReturnType<typeof createEventsService>;
