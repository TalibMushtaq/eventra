import type { PrismaClient } from "@prisma/client";

/**
 * Prisma boundary for bookings.
 *
 * Add booking queries here as the booking features land; services must not
 * import Prisma directly.
 */
export class BookingsRepository {
  constructor(private readonly db: PrismaClient) {}
}
