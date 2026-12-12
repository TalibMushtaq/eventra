import express, { type Express } from "express";
import { env } from "./env.js";
import { createArgon2PasswordHasher } from "./modules/auth/argon2-password-hasher.js";
import { createAuthRouter } from "./modules/auth/auth.router.js";
import { AuthService } from "./modules/auth/auth.service.js";
import { prisma } from "./prisma.js";

export function createApp(): Express {
  const app = express();
  app.use(express.json());

  const passwordHasher = createArgon2PasswordHasher(env);
  const authService = new AuthService(prisma, passwordHasher);
  app.use("/api/auth", createAuthRouter(authService));

  return app;
}
