import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../errors/app-error.js";
import type { AuthContext } from "../auth/auth-context.js";
import {
  EventAlreadyStartedError,
  EventNotFoundError,
} from "../events/events.errors.js";
import {
  BookingAlreadyCancelledError,
  BookingNotFoundError,
  BookingNotOwnedError,
} from "./bookings.errors.js";
import { toPublicBookingHistory, toPublicBooking } from "./bookings.presenter.js";
import type { BookingsService } from "./bookings.service.js";

const bookingIdSchema = z.uuid();

/** The router already requires a session; this narrows and returns it. */
function assertAuthenticated(request: Request): AuthContext {
  if (!request.auth) {
    throw AppError.unauthorized("UNAUTHENTICATED", "Authentication required.");
  }

  return request.auth;
}

/** Map booking and event failures to HTTP once, with no driver detail. */
function translateCancellationError(error: unknown): never {
  if (error instanceof BookingNotOwnedError) {
    throw AppError.forbidden("FORBIDDEN", error.message);
  }

  if (error instanceof BookingNotFoundError) {
    throw AppError.notFound("NOT_FOUND", error.message);
  }

  if (error instanceof BookingAlreadyCancelledError) {
    throw AppError.conflict("BOOKING_ALREADY_CANCELLED", error.message);
  }

  if (error instanceof EventNotFoundError) {
    throw AppError.notFound("NOT_FOUND", error.message);
  }

  if (error instanceof EventAlreadyStartedError) {
    throw AppError.conflict("EVENT_ALREADY_STARTED", error.message);
  }

  throw error;
}

export function createBookingsController(bookingsService: BookingsService) {
  return {
    async listMine(request: Request, response: Response): Promise<void> {
      const auth = assertAuthenticated(request);

      const bookings = await bookingsService.listBookingsForUser(auth.userId);

      response.status(200).json({
        bookings: bookings.map(toPublicBookingHistory),
      });
    },

    async cancel(request: Request, response: Response): Promise<void> {
      const auth = assertAuthenticated(request);

      const bookingId = bookingIdSchema.parse(request.params.id);

      try {
        const booking = await bookingsService.cancelBooking(
          bookingId,
          auth.userId,
        );
        response.status(200).json({ booking: toPublicBooking(booking) });
      } catch (error) {
        translateCancellationError(error);
      }
    },
  };
}

export type BookingsController = ReturnType<typeof createBookingsController>;
