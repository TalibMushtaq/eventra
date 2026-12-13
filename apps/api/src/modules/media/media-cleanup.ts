import { isMediaKey, normalizePublicPath } from "./media-key.js";
import type { StoredObjectSummary } from "../storage/storage.js";

export interface EventMediaReferences {
  coverImageUrl: string | null;
  galleryImageUrls: string[];
}

const LEGACY_MEDIA_PUBLIC_PATHS = ["/api/media"] as const;

function pathnameOf(url: string): string | null {
  if (!/^https?:\/\//i.test(url)) {
    return url;
  }

  try {
    return new URL(url).pathname;
  } catch {
    return null;
  }
}

/**
 * Read a media key from an application-relative or app-absolute URL.
 *
 * The stored contract prefers `/api/media/...`, but older rows and the admin
 * URL input may contain an absolute `https://host/api/media/...` form. Both
 * must count as references; otherwise cleanup would delete a live object.
 * Legacy prefixes also stay recognized after STORAGE_PUBLIC_PATH changes so a
 * migration cannot make every existing upload look orphaned.
 */
export function mediaKeyFromUrl(
  url: string | null | undefined,
  publicPath: string,
): string | null {
  if (!url) {
    return null;
  }

  const pathname = pathnameOf(url);

  if (!pathname) {
    return null;
  }

  const prefixes = new Set(
    [publicPath, ...LEGACY_MEDIA_PUBLIC_PATHS].map(normalizePublicPath),
  );

  for (const prefix of prefixes) {
    const prefixWithSlash = `${prefix}/`;

    if (pathname.startsWith(prefixWithSlash)) {
      const key = pathname.slice(prefixWithSlash.length);

      if (isMediaKey(key)) {
        return key;
      }
    }
  }

  return null;
}

/**
 * Build the complete set of keys referenced by any event.
 *
 * The caller passes every event row, archived ones included. Deleting an
 * object because its event is no longer discoverable would break booking
 * history and could orphan a row that an admin is still editing. A single
 * shared set also means the same object may be referenced by several events
 * without any of them owning it exclusively.
 */
export function collectReferencedMediaKeys(
  events: readonly EventMediaReferences[],
  publicPath: string,
): Set<string> {
  const keys = new Set<string>();

  for (const event of events) {
    const coverKey = mediaKeyFromUrl(event.coverImageUrl, publicPath);

    if (coverKey) {
      keys.add(coverKey);
    }

    for (const galleryUrl of event.galleryImageUrls) {
      const galleryKey = mediaKeyFromUrl(galleryUrl, publicPath);

      if (galleryKey) {
        keys.add(galleryKey);
      }
    }
  }

  return keys;
}

/**
 * Select objects safe to delete.
 *
 * Three independent guards protect a live image:
 * 1. the key must look like one of our uploads, so a shared bucket is safe;
 * 2. no event may reference it;
 * 3. it must be older than the grace period, because an admin uploads before
 *    saving the event and the row that references it may not exist yet.
 *
 * A missing timestamp is treated as "not proven old" and kept.
 */
export function findOrphanedMediaKeys(
  objects: readonly StoredObjectSummary[],
  referencedKeys: ReadonlySet<string>,
  options: { now: Date; graceMs: number },
): string[] {
  const cutoff = options.now.getTime() - options.graceMs;

  return objects
    .filter((object) => {
      if (!isMediaKey(object.key) || referencedKeys.has(object.key)) {
        return false;
      }

      return object.lastModified !== null && object.lastModified.getTime() <= cutoff;
    })
    .map((object) => object.key);
}
