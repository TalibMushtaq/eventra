import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { createEventsRepository } from "../events.repository.js";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

async function seedEvent(eventCode: string, startsAt: Date) {
  return prisma.event.create({
    data: {
      eventCode,
      name: "Spring Gala",
      venue: "Grand Hall",
      category: "Concert",
      startsAt,
      ticketPriceMinor: 49950,
      capacity: 10,
      seatsAvailable: 10,
    },
  });
}

describe("events repository", () => {
  it("treats the exact start instant as already started", async () => {
    const now = new Date("2030-01-01T12:00:00.000Z");
    await seedEvent("BEFORE", new Date(now.getTime() - 1));
    await seedEvent("EXACT", now);
    await seedEvent("AFTER", new Date(now.getTime() + 1));

    const events = await createEventsRepository(prisma).findUpcomingEvents(now);

    expect(events.map((event) => event.eventCode)).toEqual(["AFTER"]);
  });
});
