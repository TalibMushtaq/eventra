import { Router, type RequestHandler } from "express";
import { requireAdmin } from "../auth/admin.middleware.js";
import type { EventsController } from "./events.controller.js";

export function createEventsRouter(
  controller: EventsController,
  authenticationMiddleware: RequestHandler,
): Router {
  const router = Router();

  // Creation is admin-only; listing is available to any authenticated user.
  router.post("/", authenticationMiddleware, requireAdmin, controller.create);
  router.get("/", authenticationMiddleware, controller.list);

  return router;
}
