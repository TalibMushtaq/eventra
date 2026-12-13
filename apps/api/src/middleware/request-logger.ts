import type { RequestHandler } from "express";

export interface RequestLoggerOptions {
  enabled: boolean;
}

const MEDIA_PATH_PATTERN = /^\/api\/media\/[^/]+$/;

/**
 * Object keys are the only access control on public media reads, so the path
 * must not put one in an operational log. Keep the route shape for debugging.
 */
function safePath(path: string): string {
  return MEDIA_PATH_PATTERN.test(path) ? "/api/media/:key" : path;
}

export function createRequestLogger({ enabled }: RequestLoggerOptions): RequestHandler {
  return (request, response, next) => {
    if (!enabled) {
      next();
      return;
    }

    const startedAt = process.hrtime.bigint();

    response.on("finish", () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;

      // Log only non-sensitive metadata. Never log bodies, cookies,
      // authorization headers, session tokens, query strings or media keys.
      console.info(
        JSON.stringify({
          method: request.method,
          path: safePath(request.path),
          status: response.statusCode,
          durationMs: Math.round(durationMs),
        }),
      );
    });

    next();
  };
}
