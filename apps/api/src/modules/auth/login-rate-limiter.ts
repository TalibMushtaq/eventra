import type { RequestHandler } from "express";
import { AppError } from "../../errors/app-error.js";

export interface LoginRateLimitOptions {
  limit: number;
  windowMs: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

export function createLoginRateLimiter({
  limit,
  windowMs,
}: LoginRateLimitOptions): RequestHandler {
  const buckets = new Map<string, Bucket>();

  return (request, response, next) => {
    const now = Date.now();

    // Opportunistic cleanup keeps the in-memory map bounded.
    if (buckets.size >= 10_000) {
      for (const [key, bucket] of buckets) {
        if (bucket.resetAt <= now) {
          buckets.delete(key);
        }
      }
    }

    const key = request.ip ?? "unknown";
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (bucket.count >= limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      response.set("Retry-After", String(retryAfterSeconds));
      next(
        AppError.tooManyRequests(
          "TOO_MANY_REQUESTS",
          "Too many login attempts. Try again later.",
        ),
      );
      return;
    }

    bucket.count += 1;
    next();
  };
}
