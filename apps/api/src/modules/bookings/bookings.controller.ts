import type { BookingsService } from "./bookings.service.js";

/**
 * HTTP boundary for bookings.
 *
 * Request validation and response mapping belong here as handlers are added.
 */
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}
}
