import { prisma } from "../src/prisma.js";
import { createSessionFixture } from "./session-fixture.js";

export interface SeedBookingOptions {
  status?: "CONFIRMED" | "CANCELLED";
  ticketCount?: number;
  unitPriceMinor?: number;
}

/**
 * Insert a booking row with a fresh owner.
 *
 * Booking routes do not exist yet, so tests that depend on existing sales seed
 * the row directly. The row alone does not adjust availability, so callers that
 * assert the inventory invariant must set seatsAvailable to capacity minus the
 * seeded tickets themselves. Timestamps are pinned so the cancellation check
 * constraint cannot be violated by a database-clock default.
 */
export async function seedBooking(eventId: string, options: SeedBookingOptions = {}) {
  const { user } = await createSessionFixture("USER");
  const ticketCount = options.ticketCount ?? 1;
  const unitPriceMinor = options.unitPriceMinor ?? 1000;
  const status = options.status ?? "CONFIRMED";

  return prisma.booking.create({
    data: {
      userId: user.id,
      eventId,
      ticketCount,
      unitPriceMinor,
      totalPriceMinor: BigInt(unitPriceMinor) * BigInt(ticketCount),
      status,
      bookedAt: new Date(Date.now() - 60_000),
      cancelledAt: status === "CANCELLED" ? new Date() : null,
    },
  });
}
