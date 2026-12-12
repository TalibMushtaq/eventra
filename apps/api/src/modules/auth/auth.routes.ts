import { Router, type RequestHandler } from "express";
import type { AuthController } from "./auth.controller.js";

export function createAuthRouter(
  controller: AuthController,
  loginRateLimiter: RequestHandler,
): Router {
  const router = Router();
  router.post("/register", controller.register);
  router.post("/login", loginRateLimiter, controller.login);
  return router;
}
