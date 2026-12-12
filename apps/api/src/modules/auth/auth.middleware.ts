import type { RequestHandler } from "express";
import { AppError } from "../../errors/app-error.js";
import { InvalidSessionError } from "./auth.errors.js";
import type { AuthService } from "./auth.service.js";
import { getSessionToken } from "./session-cookie.js";

export function createAuthenticationMiddleware(authService: AuthService): RequestHandler {
  return async (request, _response, next) => {
    const token = getSessionToken(request.headers.cookie);
    if (!token) {
      next(AppError.unauthorized("UNAUTHENTICATED", "Authentication required."));
      return;
    }

    try {
      request.auth = await authService.authenticateSession(token);
      next();
    } catch (error) {
      if (error instanceof InvalidSessionError) {
        next(AppError.unauthorized("UNAUTHENTICATED", "Authentication required."));
        return;
      }

      next(error);
    }
  };
}
