import type { Request, RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Multipart is deliberately narrow: only the image upload collection accepts
 * it. Every other mutation keeps the JSON-only rule, so allowing uploads does
 * not turn registration or event writes into form-encoded endpoints.
 */
function acceptsMultipart(request: Request): boolean {
  // Normalize one trailing slash so both `/api/media` and `/api/media/` reach
  // the same upload route without widening the rule to other mutations.
  return (
    request.method === "POST" &&
    request.path.replace(/\/+$/, "") === "/api/media"
  );
}

function hasBody(request: Request): boolean {
  const contentLength = request.headers["content-length"];
  return (
    (contentLength !== undefined && contentLength !== "0") ||
    request.headers["transfer-encoding"] !== undefined
  );
}

export const requireJsonBody: RequestHandler = (request, _response, next) => {
  if (!MUTATION_METHODS.has(request.method) || !hasBody(request)) {
    next();
    return;
  }

  if (acceptsMultipart(request) && request.is("multipart/form-data")) {
    next();
    return;
  }

  if (!request.is("application/json")) {
    next(
      AppError.unsupportedMediaType(
        "UNSUPPORTED_MEDIA_TYPE",
        "Mutations must use application/json.",
      ),
    );
    return;
  }

  next();
};
