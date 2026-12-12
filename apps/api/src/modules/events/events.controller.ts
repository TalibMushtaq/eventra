import { createEventSchema, updateEventSchema, type PublicEvent } from "@app/contracts";
import type { Event } from "@prisma/client";
import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../errors/app-error.js";
import {
  EventAlreadyStartedError,
  EventCodeInUseError,
  EventHasConfirmedBookingsError,
  EventNotFoundError,
} from "./events.errors.js";
import type { EventsService } from "./events.service.js";

const eventIdSchema = z.uuid();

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

/** The router already requires a session; this narrows the optional field. */
function assertAuthenticated(request: Request): void {
  if (!request.auth) {
    throw AppError.unauthorized("UNAUTHENTICATED", "Authentication required.");
  }
}

export function createEventsController(eventsService: EventsService) {
  return {
    async create(request: Request, response: Response): Promise<void> {
      assertAuthenticated(request);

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
      assertAuthenticated(request);

      const events = await eventsService.listUpcomingEvents();

      response.status(200).json({ events: events.map(toPublicEvent) });
    },

    async update(request: Request, response: Response): Promise<void> {
      assertAuthenticated(request);

      const eventId = eventIdSchema.parse(request.params.id);
      const input = updateEventSchema.parse(request.body);

      try {
        const event = await eventsService.updateEvent(eventId, input);
        response.status(200).json({ event: toPublicEvent(event) });
      } catch (error) {
        if (error instanceof EventCodeInUseError) {
          throw AppError.conflict("EVENT_CODE_IN_USE", error.message);
        }

        if (error instanceof EventNotFoundError) {
          throw AppError.notFound("NOT_FOUND", error.message);
        }

        if (error instanceof EventAlreadyStartedError) {
          throw AppError.conflict("EVENT_ALREADY_STARTED", error.message);
        }

        if (error instanceof EventHasConfirmedBookingsError) {
          throw AppError.conflict("EVENT_HAS_CONFIRMED_BOOKINGS", error.message);
        }

        throw error;
      }
    },
  };
}

export type EventsController = ReturnType<typeof createEventsController>;
