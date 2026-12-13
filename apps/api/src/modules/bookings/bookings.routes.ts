import { Router, type RequestHandler } from "express";
import type { BookingsController } from "./bookings.controller.js";

export function createBookingsRouter(
  controller: BookingsController,
  authenticationMiddleware: RequestHandler,
): Router {
  const router = Router();

  // Personal history is scoped by the session, never by a query parameter.
  router.get("/me", authenticationMiddleware, controller.listMine);

  return router;
}
