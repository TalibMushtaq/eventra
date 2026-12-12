import { createEventSchema, type PublicEvent } from "@app/contracts";
import type { Event } from "@prisma/client";
import type { Request, Response } from "express";
import { AppError } from "../../errors/app-error.js";
import { EventCodeInUseError } from "./events.errors.js";
import type { EventsService } from "./events.service.js";

/** Expose only client-visible fields; archival state stays server-side. */
function toPublicEvent(event: Event): PublicEvent {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: event.startsAt.toISOString(),
    ticketPriceMinor: event.ticketPriceMinor,
    capacity: event.capacity,
    seatsAvailable: event.seatsAvailable,
  };
}

export function createEventsController(eventsService: EventsService) {
  return {
    async create(request: Request, response: Response): Promise<void> {
      // The router already requires a session; this narrows the optional field
      // for the type checker without trusting client input.
      if (!request.auth) {
        throw AppError.unauthorized("UNAUTHENTICATED", "Authentication required.");
      }

      const input = createEventSchema.parse(request.body);

      try {
        const event = await eventsService.createEvent(input);
        response.status(201).json({ event: toPublicEvent(event) });
      } catch (error) {
        // The database constraint decides uniqueness; report it as a conflict
        // without exposing the constraint name or driver details.
        if (error instanceof EventCodeInUseError) {
          throw AppError.conflict("EVENT_CODE_IN_USE", error.message);
        }

        throw error;
      }
    },

    async list(request: Request, response: Response): Promise<void> {
      if (!request.auth) {
        throw AppError.unauthorized("UNAUTHENTICATED", "Authentication required.");
      }

      const events = await eventsService.listUpcomingEvents();

      response.status(200).json(events.map(toPublicEvent));
    },
  };
}

export type EventsController = ReturnType<typeof createEventsController>;
