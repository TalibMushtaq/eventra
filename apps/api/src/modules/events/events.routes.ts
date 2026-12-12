import { Router } from "express";
import type { EventsController } from "./events.controller.js";

export function createEventsRouter(controller: EventsController): Router {
  const router = Router();
  // Register event endpoints here as handlers are added to EventsController.
  return router;
}
