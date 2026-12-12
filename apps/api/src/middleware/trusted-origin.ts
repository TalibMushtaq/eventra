import type { Request, RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function normalizeOrigin(origin: string): string {
  return origin.replace(/\/$/, "");
}

export type SessionCookiePresence = (request: Request) => boolean;

export function createTrustedOriginMiddleware(
  trustedOrigins: readonly string[],
  carriesSessionCookie: SessionCookiePresence,
): RequestHandler {
  const allowedOrigins = new Set(trustedOrigins.map(normalizeOrigin));

  return (request, _response, next) => {
    if (!MUTATION_METHODS.has(request.method)) {
      next();
      return;
    }

    const origin = request.get("origin");
    if (!origin) {
      // Browser mutations carrying the session cookie must identify their origin.
      if (carriesSessionCookie(request)) {
        next(AppError.forbidden("UNTRUSTED_ORIGIN", "Request origin is not allowed."));
        return;
      }

      next();
      return;
    }

    if (!allowedOrigins.has(normalizeOrigin(origin))) {
      next(AppError.forbidden("UNTRUSTED_ORIGIN", "Request origin is not allowed."));
      return;
    }

    next();
  };
}
