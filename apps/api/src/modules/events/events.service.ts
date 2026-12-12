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
  };
}

export type EventsService = ReturnType<typeof createEventsService>;
