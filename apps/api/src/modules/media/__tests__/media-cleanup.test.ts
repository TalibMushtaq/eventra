import { describe, expect, it } from "vitest";
import {
  collectReferencedMediaKeys,
  findOrphanedMediaKeys,
  mediaKeyFromUrl,
} from "../media-cleanup.js";

const PUBLIC_PATH = "/api/media";
const GRACE_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-20T12:00:00.000Z");
const OLD = new Date("2026-12-01T12:00:00.000Z");
const KEY = "event-6f0e0e5e-7c55-4a0e-9b2d-0f1b2c3d4e5f.png";
const OTHER_KEY = "event-0f5c2d1e-3a4b-4c5d-8e9f-a0b1c2d3e4f5.jpg";

describe("mediaKeyFromUrl", () => {
  it("extracts keys only from this application's media prefix", () => {
    expect(mediaKeyFromUrl(`${PUBLIC_PATH}/${KEY}`, PUBLIC_PATH)).toBe(KEY);
    expect(mediaKeyFromUrl(`https://app.example.com${PUBLIC_PATH}/${KEY}`, PUBLIC_PATH)).toBe(KEY);
    expect(mediaKeyFromUrl(`/images/catalog/live-concert.webp`, PUBLIC_PATH)).toBeNull();
    expect(mediaKeyFromUrl(`https://cdn.example.com/${KEY}`, PUBLIC_PATH)).toBeNull();
    expect(mediaKeyFromUrl(null, PUBLIC_PATH)).toBeNull();
  });

  it("recognizes the legacy media prefix after a configured path change", () => {
    expect(mediaKeyFromUrl(`/api/media/${KEY}`, "/media")).toBe(KEY);
    expect(mediaKeyFromUrl(`${PUBLIC_PATH}/${KEY}`, "/media")).toBe(KEY);
  });

  it("refuses keys that do not match the upload shape", () => {
    expect(mediaKeyFromUrl(`${PUBLIC_PATH}/../secret.png`, PUBLIC_PATH)).toBeNull();
    expect(mediaKeyFromUrl(`${PUBLIC_PATH}/not-a-key.png`, PUBLIC_PATH)).toBeNull();
    expect(mediaKeyFromUrl(`${PUBLIC_PATH}/${KEY}.svg`, PUBLIC_PATH)).toBeNull();
  });
});

describe("collectReferencedMediaKeys", () => {
  it("collects cover and gallery references from every event, archived included", () => {
    const references = collectReferencedMediaKeys(
      [
        {
          coverImageUrl: `${PUBLIC_PATH}/${KEY}`,
          galleryImageUrls: [
            `${PUBLIC_PATH}/${OTHER_KEY}`,
            "/images/catalog/live-concert.webp",
          ],
        },
        {
          coverImageUrl: null,
          galleryImageUrls: [`${PUBLIC_PATH}/${KEY}`],
        },
      ],
      PUBLIC_PATH,
    );

    expect(references).toEqual(new Set([KEY, OTHER_KEY]));
  });
});

describe("findOrphanedMediaKeys", () => {
  it("selects only old, unreferenced upload keys", () => {
    const orphans = findOrphanedMediaKeys(
      [
        { key: KEY, lastModified: OLD, size: 10 },
        { key: OTHER_KEY, lastModified: OLD, size: 10 },
        { key: "event-2b8b7cf5-7e54-4f8f-9d5b-3c2f1a0e9d8c.webp", lastModified: OLD, size: 10 },
      ],
      new Set([OTHER_KEY]),
      { now: NOW, graceMs: GRACE_MS },
    );

    expect(orphans).toEqual([KEY, "event-2b8b7cf5-7e54-4f8f-9d5b-3c2f1a0e9d8c.webp"]);
  });

  it("keeps a recent upload that an admin may not have saved yet", () => {
    const orphans = findOrphanedMediaKeys(
      [{ key: KEY, lastModified: new Date("2026-12-20T11:00:00.000Z"), size: 10 }],
      new Set(),
      { now: NOW, graceMs: GRACE_MS },
    );

    expect(orphans).toEqual([]);
  });

  it("keeps referenced objects even when another event still points at them", () => {
    const orphans = findOrphanedMediaKeys(
      [{ key: KEY, lastModified: OLD, size: 10 }],
      new Set([KEY]),
      { now: NOW, graceMs: GRACE_MS },
    );

    expect(orphans).toEqual([]);
  });

  it("ignores unrelated objects in a shared bucket", () => {
    const orphans = findOrphanedMediaKeys(
      [
        { key: "backups/database.sql.gz", lastModified: OLD, size: 10 },
        { key: "another-app/logo.png", lastModified: OLD, size: 10 },
        {
          key: "6f0e0e5e-7c55-4a0e-9b2d-0f1b2c3d4e5f.png",
          lastModified: OLD,
          size: 10,
        },
      ],
      new Set(),
      { now: NOW, graceMs: GRACE_MS },
    );

    expect(orphans).toEqual([]);
  });

  it("keeps an object whose age cannot be proven", () => {
    const orphans = findOrphanedMediaKeys(
      [{ key: KEY, lastModified: null, size: 10 }],
      new Set(),
      { now: NOW, graceMs: GRACE_MS },
    );

    expect(orphans).toEqual([]);
  });
});
