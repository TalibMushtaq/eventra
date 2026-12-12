import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { seedEvent } from "../../../../tests/event-fixture.js";
import { createEventsRepository } from "../events.repository.js";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

describe("events repository", () => {
  it("treats the exact start instant as already started", async () => {
    const now = new Date("2030-01-01T12:00:00.000Z");
    await seedEvent(new Date(now.getTime() - 1), { eventCode: "BEFORE" });
    await seedEvent(now, { eventCode: "EXACT" });
    await seedEvent(new Date(now.getTime() + 1), { eventCode: "AFTER" });

    const events = await createEventsRepository(prisma).findUpcomingEvents(now);

    expect(events.map((event) => event.eventCode)).toEqual(["AFTER"]);
  });
});
