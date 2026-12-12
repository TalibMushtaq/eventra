import { Router, type RequestHandler } from "express";
import { requireAdmin } from "../auth/admin.middleware.js";
import type { EventsController } from "./events.controller.js";

export function createEventsRouter(
  controller: EventsController,
  authenticationMiddleware: RequestHandler,
): Router {
  const router = Router();

  // Creation is an admin action; authenticated listing arrives with discovery.
  router.post("/", authenticationMiddleware, requireAdmin, controller.create);

  return router;
}
