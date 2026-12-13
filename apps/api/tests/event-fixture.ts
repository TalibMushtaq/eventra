import { prisma } from "../src/prisma.js";

export interface SeedEventOptions {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: string;
  ticketPriceMinor?: number;
  capacity?: number;
  seatsAvailable?: number;
  deletedAt?: Date | null;
}

let sequence = 0;

/**
 * Insert an event row directly.
 *
 * Route tests need rows in lifecycle states the create endpoint deliberately
 * refuses to produce, such as past, archived, or partially sold events.
 * Availability defaults to capacity so seeded rows satisfy the database check.
 */
export async function seedEvent(startsAt: Date, options: SeedEventOptions = {}) {
  sequence += 1;
  const capacity = options.capacity ?? 10;

  return prisma.event.create({
    data: {
      eventCode: options.eventCode ?? `EVENT-${sequence}`,
      name: options.name ?? "Spring Gala",
      venue: options.venue ?? "Grand Hall",
      category: options.category ?? "Concert",
      startsAt,
      ticketPriceMinor: options.ticketPriceMinor ?? 49950,
      capacity,
      seatsAvailable: options.seatsAvailable ?? capacity,
      deletedAt: options.deletedAt ?? null,
    },
  });
}
