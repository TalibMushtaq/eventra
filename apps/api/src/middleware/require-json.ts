import type { Request, RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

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
