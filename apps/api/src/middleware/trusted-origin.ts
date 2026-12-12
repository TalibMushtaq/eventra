import type { RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function normalizeOrigin(origin: string): string {
  return origin.replace(/\/$/, "");
}

export function createTrustedOriginMiddleware(
  trustedOrigins: readonly string[],
): RequestHandler {
  const allowedOrigins = new Set(trustedOrigins.map(normalizeOrigin));

  return (request, _response, next) => {
    if (!MUTATION_METHODS.has(request.method)) {
      next();
      return;
    }

    const origin = request.get("origin");
    if (!origin) {
      // Non-browser clients do not send Origin; browsers send it for mutations.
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
