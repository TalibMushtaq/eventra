import { Router, type RequestHandler } from "express";
import { requireAdmin } from "../auth/admin.middleware.js";
import type { EventsController } from "./events.controller.js";

export function createEventsRouter(
  controller: EventsController,
  authenticationMiddleware: RequestHandler,
): Router {
  const router = Router();

  // Every mutation is admin-only; listing needs any authenticated user.
  router.post("/", authenticationMiddleware, requireAdmin, controller.create);
  router.put("/:id", authenticationMiddleware, requireAdmin, controller.update);
  router.post(
    "/:id/add-seats",
    authenticationMiddleware,
    requireAdmin,
    controller.addSeats,
  );
  router.post("/:id/book", authenticationMiddleware, controller.book);
  router.delete("/:id", authenticationMiddleware, requireAdmin, controller.archive);
  router.get("/search", authenticationMiddleware, controller.search);
  // Registered after /search so the literal path wins over the id param.
  router.get("/:id", authenticationMiddleware, controller.getById);
  router.get("/", authenticationMiddleware, controller.list);

  return router;
}
