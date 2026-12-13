/**
 * Media keys are flat, opaque names with a server-owned prefix, UUID and
 * extension.
 *
 * The prefix declares which objects this application owns, so cleanup can
 * ignore other tenants in a shared bucket. Flat keys mean the read route needs
 * one path segment and cannot be talked into traversal. The pattern also lets
 * orphan cleanup ignore unrelated objects that may live in the same bucket.
 */
export const MEDIA_KEY_PATTERN =
  /^event-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp)$/;

export function isMediaKey(value: string): boolean {
  return MEDIA_KEY_PATTERN.test(value);
}

/** Normalize a configured prefix so joining never emits a double slash. */
export function normalizePublicPath(publicPath: string): string {
  return publicPath.replace(/\/+$/, "");
}

/**
 * Build the stable URL stored in PostgreSQL.
 *
 * The value is application-relative on purpose: the same row works behind the
 * Vite proxy, a production reverse proxy or a future CDN rewrite, and never
 * records the MinIO host or a developer's localhost port.
 */
export function mediaUrlForKey(key: string, publicPath: string): string {
  return `${normalizePublicPath(publicPath)}/${key}`;
}
