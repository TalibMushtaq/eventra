import type { User } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { AuthService, EmailAlreadyRegisteredError } from "./auth.service.js";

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

export function createAuthRouter(authService: AuthService): Router {
  const router = Router();

  router.post("/register", async (request, response) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: { code: "VALIDATION_ERROR", message: "Invalid registration details." },
      });
      return;
    }

    try {
      const user = await authService.register(parsed.data);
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
  });

  return router;
}
