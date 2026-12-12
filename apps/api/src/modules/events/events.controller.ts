import type { EventsService } from "./events.service.js";

/**
 * HTTP boundary for events.
 *
 * Request validation and response mapping belong here as handlers are added.
 */
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}
}
