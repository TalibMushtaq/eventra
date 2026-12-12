import type { RequestHandler } from "express";

export interface RequestLoggerOptions {
  enabled: boolean;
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
      // authorization headers, session tokens, or query strings.
      console.info(
        JSON.stringify({
          method: request.method,
          path: request.path,
          status: response.statusCode,
          durationMs: Math.round(durationMs),
        }),
      );
    });

    next();
  };
}
