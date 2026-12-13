import { Router, type RequestHandler } from "express";
import type { BookingsController } from "./bookings.controller.js";

export function createBookingsRouter(
  controller: BookingsController,
  authenticationMiddleware: RequestHandler,
): Router {
  const router = Router();

  // Personal history is scoped by the session, never by a query parameter.
  router.get("/me", authenticationMiddleware, controller.listMine);
  // Cancellation is owner-checked inside the transaction, after the locks.
  router.post("/:id/cancel", authenticationMiddleware, controller.cancel);

  return router;
}
