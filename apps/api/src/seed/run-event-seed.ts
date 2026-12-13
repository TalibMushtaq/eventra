import "dotenv/config";
import { disconnectPrisma, prisma } from "../prisma.js";
import { sampleEvents } from "./sample-events.js";

/**
 * Idempotent development seed for the Eventra catalogue.
 *
 * Upserts by canonical event code and never touches capacity or availability,
 * so re-running cannot rewrite sold inventory.
 */
async function main(): Promise<void> {
  for (const sample of sampleEvents) {
    await prisma.event.upsert({
      where: { eventCode: sample.eventCode },
      create: sample,
      update: {
        name: sample.name,
        venue: sample.venue,
        category: sample.category,
        startsAt: sample.startsAt,
        ticketPriceMinor: sample.ticketPriceMinor,
        description: sample.description,
        coverImageUrl: sample.coverImageUrl,
        galleryImageUrls: sample.galleryImageUrls,
        latitude: sample.latitude,
        longitude: sample.longitude,
      },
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
