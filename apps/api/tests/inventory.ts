import { expect } from "vitest";
import { prisma } from "../src/prisma.js";

/**
 * Assert the inventory invariant on the shared client.
 *
 * capacity = seatsAvailable + every confirmed ticket, so a lost write, a double
 * restoration, or a partially applied transaction shows up regardless of which
 * response the operation produced.
 */
export async function expectInventoryInvariant(eventId: string) {
  const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
  const confirmed = await prisma.booking.aggregate({
    where: { eventId, status: "CONFIRMED" },
    _sum: { ticketCount: true },
  });

  expect(event.capacity).toBe(
    event.seatsAvailable + (confirmed._sum.ticketCount ?? 0),
  );

  return event;
}
