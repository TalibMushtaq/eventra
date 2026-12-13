import "dotenv/config";
import { env } from "../env.js";
import { disconnectPrisma, prisma } from "../prisma.js";
import {
  collectReferencedMediaKeys,
  findOrphanedMediaKeys,
} from "../modules/media/media-cleanup.js";
import { createS3Storage } from "../modules/storage/s3-storage.js";

/**
 * Conservative window for an upload that has not been attached to an event
 * yet. The admin form uploads first and saves the event later, so deleting
 * immediately would race a normal edit.
 */
const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;

async function run(): Promise<void> {
  const storage = createS3Storage({
    endpoint: env.STORAGE_ENDPOINT,
    region: env.STORAGE_REGION,
    bucket: env.STORAGE_BUCKET,
    accessKeyId: env.STORAGE_ACCESS_KEY_ID,
    secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY,
    forcePathStyle: env.STORAGE_FORCE_PATH_STYLE,
  });

  // Read every event, archived included: an archived row still owns its cover
  // and gallery, and another event may share the same image key.
  const [objects, events] = await Promise.all([
    storage.listObjects(),
    prisma.event.findMany({
      select: { coverImageUrl: true, galleryImageUrls: true },
    }),
  ]);

  const referencedKeys = collectReferencedMediaKeys(
    events,
    env.STORAGE_PUBLIC_PATH,
  );
  const orphans = findOrphanedMediaKeys(objects, referencedKeys, {
    now: new Date(),
    graceMs: ORPHAN_GRACE_MS,
  });

  let deleted = 0;
  let failed = 0;

  for (const key of orphans) {
    try {
      await storage.deleteObject(key);
      deleted += 1;
    } catch {
      // Continue with the rest of the batch; the next run retries failures.
      failed += 1;
    }
  }

  // Log counts only: object keys are not secrets, but they are also not useful
  // in routine operational logs.
  console.log(
    `Orphaned upload cleanup: ${deleted} deleted, ${failed} failed, ` +
      `${referencedKeys.size} referenced keys preserved.`,
  );
}

run()
  .catch(() => {
    // Never print driver or credential details; an operator sees the failure
    // and the process exits nonzero for the scheduler.
    console.error("Orphaned upload cleanup failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma().catch(() => undefined);
  });
