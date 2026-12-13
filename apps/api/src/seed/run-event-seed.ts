import "dotenv/config";
import { disconnectPrisma, prisma } from "../prisma.js";
import { sampleEvents } from "./sample-events.js";

/**
 * Idempotent development seed for the Eventra catalogue.
 *
 * Creates only the sample events that are missing. Existing rows are left
 * untouched: `startsAt` is relative to the seed run, so updating it would move
 * the dates on every setup, and a developer's edits to a seeded event must
 * survive a re-run. Capacity and availability are never written either.
 */
async function main(): Promise<void> {
  for (const sample of sampleEvents) {
    await prisma.event.upsert({
      where: { eventCode: sample.eventCode },
      create: sample,
      // An empty update keeps the row stable; using the sample fields here
      // would revert edits and shift every seeded start time on each run.
      update: {},
    });
  }

  // Counts only; no event content in logs.
  console.log(`Sample event seed: ${sampleEvents.length} events ensured.`);
}

main()
  .catch(() => {
    console.error("Sample event seed failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma().catch(() => undefined);
  });
