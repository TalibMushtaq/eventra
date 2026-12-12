import { registerSchema } from "@app/contracts";
import type { User } from "@prisma/client";
import type { Request, Response } from "express";
import { AppError } from "../../errors/app-error.js";
import { EmailAlreadyRegisteredError } from "./auth.errors.js";
import type { AuthService } from "./auth.service.js";

function toPublicUser(user: User) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (request: Request, response: Response): Promise<void> => {
    const input = registerSchema.parse(request.body);

    try {
      const user = await this.authService.register(input);
      response.status(201).json({ user: toPublicUser(user) });
    } catch (error) {
      if (error instanceof EmailAlreadyRegisteredError) {
        throw AppError.conflict("EMAIL_IN_USE", error.message);
      }

      throw error;
    }
  };
}
