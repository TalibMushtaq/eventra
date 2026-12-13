import type { Request, Response } from "express";
import { AppError } from "../../errors/app-error.js";
import type { AuthContext } from "../auth/auth-context.js";
import { toPublicBookingHistory } from "./bookings.presenter.js";
import type { BookingsService } from "./bookings.service.js";

/** The router already requires a session; this narrows and returns it. */
function assertAuthenticated(request: Request): AuthContext {
  if (!request.auth) {
    throw AppError.unauthorized("UNAUTHENTICATED", "Authentication required.");
  }

  return request.auth;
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
  };
}

export type BookingsController = ReturnType<typeof createBookingsController>;
