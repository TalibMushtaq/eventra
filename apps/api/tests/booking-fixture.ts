import { prisma } from "../src/prisma.js";
import { createSessionFixture } from "./session-fixture.js";

export interface SeedBookingOptions {
  status?: "CONFIRMED" | "CANCELLED";
  ticketCount?: number;
  unitPriceMinor?: number;
  /** Attribute the row to an existing user instead of a fresh one. */
  userId?: string;
  /** Override the pinned booking time so ordering tests can be explicit. */
  bookedAt?: Date;
}

/**
 * Insert a booking row for a user (a fresh one unless `userId` is given).
 *
 * Booking rows are seeded directly because only creation has a route so far.
 * The row alone does not adjust availability, so callers that assert the
 * inventory invariant must set seatsAvailable to capacity minus the seeded
 * tickets themselves. Timestamps are pinned so the cancellation check
 * constraint cannot be violated by a database-clock default.
 */
export async function seedBooking(eventId: string, options: SeedBookingOptions = {}) {
  const userId = options.userId ?? (await createSessionFixture("USER")).user.id;
  const ticketCount = options.ticketCount ?? 1;
  const unitPriceMinor = options.unitPriceMinor ?? 1000;
  const status = options.status ?? "CONFIRMED";
  const bookedAt = options.bookedAt ?? new Date(Date.now() - 60_000);

  return prisma.booking.create({
    data: {
      userId,
      eventId,
      ticketCount,
      unitPriceMinor,
      totalPriceMinor: BigInt(unitPriceMinor) * BigInt(ticketCount),
      status,
      bookedAt,
      // Never predate the booking, even if a test pins a future time.
      cancelledAt:
        status === "CANCELLED"
          ? new Date(Math.max(Date.now(), bookedAt.getTime()))
          : null,
    },
  });
}
