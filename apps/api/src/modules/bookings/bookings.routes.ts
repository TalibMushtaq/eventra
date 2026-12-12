import { Router } from "express";
import type { BookingsController } from "./bookings.controller.js";

export function createBookingsRouter(controller: BookingsController): Router {
  const router = Router();
  // Register booking endpoints here as handlers are added to BookingsController.
  return router;
}
