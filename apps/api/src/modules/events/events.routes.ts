import { Router, type RequestHandler } from "express";
import { requireAdmin } from "../auth/admin.middleware.js";
import type { EventsController } from "./events.controller.js";

export function createEventsRouter(
  controller: EventsController,
  authenticationMiddleware: RequestHandler,
): Router {
  const router = Router();

  // Creation and updates are admin-only; listing needs any authenticated user.
  router.post("/", authenticationMiddleware, requireAdmin, controller.create);
  router.put("/:id", authenticationMiddleware, requireAdmin, controller.update);
  router.post(
    "/:id/add-seats",
    authenticationMiddleware,
    requireAdmin,
    controller.addSeats,
  );
  router.delete("/:id", authenticationMiddleware, requireAdmin, controller.archive);
  router.get("/", authenticationMiddleware, controller.list);

  return router;
}
