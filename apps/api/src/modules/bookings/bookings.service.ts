import type { BookingsRepository } from "./bookings.repository.js";

/**
 * Business rules and transaction orchestration for bookings.
 *
 * The route layer is intentionally empty until the booking features land.
 */
export class BookingsService {
  constructor(private readonly bookingsRepository: BookingsRepository) {}
}
