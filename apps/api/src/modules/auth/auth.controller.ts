import type { User } from "@prisma/client";
import type { Request, Response } from "express";
import { z } from "zod";
import { EmailAlreadyRegisteredError } from "./auth.errors.js";
import type { AuthService } from "./auth.service.js";

const registerSchema = z.strictObject({
  name: z.preprocess(
    (value) => (typeof value === "string" ? value.trim() : value),
    z.string().min(1),
  ),
  email: z.preprocess(
    (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
    z.email(),
  ),
  password: z.string().min(8).max(128),
});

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
