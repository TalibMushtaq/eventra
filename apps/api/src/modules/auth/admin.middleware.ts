import type { RequestHandler } from "express";
import { AppError } from "../../errors/app-error.js";

export const requireAdmin: RequestHandler = (request, _response, next) => {
  if (!request.auth) {
    next(AppError.unauthorized("UNAUTHENTICATED", "Authentication required."));
    return;
  }

  if (request.auth.role !== "ADMIN") {
    next(AppError.forbidden("FORBIDDEN", "Admin access required."));
    return;
  }

  next();
};
