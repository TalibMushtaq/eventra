import { Router, type RequestHandler } from "express";
import type { AuthController } from "./auth.controller.js";

export function createAuthRouter(
  controller: AuthController,
  loginRateLimiter: RequestHandler,
  authenticationMiddleware: RequestHandler,
): Router {
  const router = Router();
  router.post("/register", controller.register);
  router.post("/login", loginRateLimiter, controller.login);
  router.get("/me", authenticationMiddleware, controller.me);
  router.post("/logout", authenticationMiddleware, controller.logout);
  return router;
}
