import { registerSchema } from "@app/contracts";
import type { User } from "@prisma/client";
import type { Request, Response } from "express";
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
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: { code: "VALIDATION_ERROR", message: "Invalid registration details." },
      });
      return;
    }

    try {
      const user = await this.authService.register(parsed.data);
      response.status(201).json({ user: toPublicUser(user) });
    } catch (error) {
      if (error instanceof EmailAlreadyRegisteredError) {
        response.status(409).json({
          error: {
            code: "EMAIL_IN_USE",
            message: error.message,
          },
        });
        return;
      }

      throw error;
    }
  };
}
