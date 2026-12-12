import { loginSchema, registerSchema, type PublicUser } from "@app/contracts";
import type { User } from "@prisma/client";
import type { Request, Response } from "express";
import { AppError } from "../../errors/app-error.js";
import {
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidSessionError,
} from "./auth.errors.js";
import type { AuthService } from "./auth.service.js";
import { clearSessionCookie, setSessionCookie } from "./session-cookie.js";

function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

export interface AuthControllerOptions {
  secureCookies: boolean;
}

export function createAuthController(
  authService: AuthService,
  options: AuthControllerOptions,
) {
  return {
    async register(request: Request, response: Response): Promise<void> {
      const input = registerSchema.parse(request.body);

      try {
        const user = await authService.register(input);
        response.status(201).json({ user: toPublicUser(user) });
      } catch (error) {
        if (error instanceof EmailAlreadyRegisteredError) {
          throw AppError.conflict("EMAIL_IN_USE", error.message);
        }

        throw error;
      }
    },

    async login(request: Request, response: Response): Promise<void> {
      const input = loginSchema.parse(request.body);

      try {
        const { user, token, expiresAt } = await authService.login(input);
        setSessionCookie(response, token, {
          secure: options.secureCookies,
          expiresAt,
        });
        response.status(200).json({ user: toPublicUser(user) });
      } catch (error) {
        if (error instanceof InvalidCredentialsError) {
          throw AppError.unauthorized(
            "INVALID_CREDENTIALS",
            "Invalid email or password.",
          );
        }

        throw error;
      }
    },

    async me(request: Request, response: Response): Promise<void> {
      const auth = request.auth;

      if (!auth) {
        throw AppError.unauthorized("UNAUTHENTICATED", "Authentication required.");
      }

      try {
        const user = await authService.getCurrentUser(auth.userId);
        response.status(200).json({ user: toPublicUser(user) });
      } catch (error) {
        if (error instanceof InvalidSessionError) {
          throw AppError.unauthorized("UNAUTHENTICATED", "Authentication required.");
        }

        throw error;
      }
    },

    async logout(request: Request, response: Response): Promise<void> {
      const auth = request.auth;

      if (!auth) {
        throw AppError.unauthorized("UNAUTHENTICATED", "Authentication required.");
      }

      await authService.revokeSession(auth.sessionId);
      clearSessionCookie(response, options.secureCookies);
      response.status(204).end();
    },
  };
}

export type AuthController = ReturnType<typeof createAuthController>;
