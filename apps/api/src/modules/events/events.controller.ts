import {
  addSeatsSchema,
  bookTicketsSchema,
  createEventSchema,
  searchEventsQuerySchema,
  updateEventSchema,
  type PublicEvent,
} from "@app/contracts";
import type { Event } from "@prisma/client";
import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../errors/app-error.js";
import type { AuthContext } from "../auth/auth-context.js";
import { toPublicBooking } from "../bookings/bookings.presenter.js";
import {
  EventAlreadyStartedError,
  EventCodeInUseError,
  EventHasConfirmedBookingsError,
  EventNotFoundError,
  InsufficientSeatsError,
  SeatCapacityOverflowError,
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
    description: event.description,
    coverImageUrl: event.coverImageUrl,
    galleryImageUrls: event.galleryImageUrls,
    latitude: event.latitude,
    longitude: event.longitude,
  };
}

/** The router already requires a session; this narrows and returns it. */
function assertAuthenticated(request: Request): AuthContext {
  if (!request.auth) {
    throw AppError.unauthorized("UNAUTHENTICATED", "Authentication required.");
  }

  return request.auth;
}

/**
 * Map event domain errors to HTTP once, so every handler answers with the same
 * code for the same failure. Constraint details never reach the client.
 */
function translateEventError(error: unknown): never {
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

  if (error instanceof SeatCapacityOverflowError) {
    throw AppError.conflict("SEAT_CAPACITY_OVERFLOW", error.message);
  }

  if (error instanceof InsufficientSeatsError) {
    throw AppError.conflict("INSUFFICIENT_SEATS", error.message);
  }

  throw error;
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
        translateEventError(error);
      }
    },

    async list(request: Request, response: Response): Promise<void> {
      assertAuthenticated(request);

      const events = await eventsService.listUpcomingEvents();

      response.status(200).json({ events: events.map(toPublicEvent) });
    },

    async search(request: Request, response: Response): Promise<void> {
      assertAuthenticated(request);

      const filters = searchEventsQuerySchema.parse(request.query);
      const events = await eventsService.searchEvents(filters);

      response.status(200).json({ events: events.map(toPublicEvent) });
    },

    async getById(request: Request, response: Response): Promise<void> {
      assertAuthenticated(request);

      const eventId = eventIdSchema.parse(request.params.id);

      try {
        const event = await eventsService.getEventById(eventId);
        response.status(200).json({ event: toPublicEvent(event) });
      } catch (error) {
        translateEventError(error);
      }
    },

    async update(request: Request, response: Response): Promise<void> {
      assertAuthenticated(request);

      const eventId = eventIdSchema.parse(request.params.id);
      const input = updateEventSchema.parse(request.body);

      try {
        const event = await eventsService.updateEvent(eventId, input);
        response.status(200).json({ event: toPublicEvent(event) });
      } catch (error) {
        translateEventError(error);
      }
    },

    async addSeats(request: Request, response: Response): Promise<void> {
      assertAuthenticated(request);

      const eventId = eventIdSchema.parse(request.params.id);
      const { seats } = addSeatsSchema.parse(request.body);

      try {
        const event = await eventsService.addSeats(eventId, seats);
        response.status(200).json({ event: toPublicEvent(event) });
      } catch (error) {
        translateEventError(error);
      }
    },

    async archive(request: Request, response: Response): Promise<void> {
      assertAuthenticated(request);

      const eventId = eventIdSchema.parse(request.params.id);

      try {
        await eventsService.archiveEvent(eventId);
        response.status(204).end();
      } catch (error) {
        translateEventError(error);
      }
    },

    async book(request: Request, response: Response): Promise<void> {
      const auth = assertAuthenticated(request);

      const eventId = eventIdSchema.parse(request.params.id);
      const { tickets } = bookTicketsSchema.parse(request.body);

      try {
        const booking = await eventsService.bookTickets(
          eventId,
          auth.userId,
          tickets,
        );
        response.status(201).json({ booking: toPublicBooking(booking) });
      } catch (error) {
        translateEventError(error);
      }
    },
  };
}

export type EventsController = ReturnType<typeof createEventsController>;
