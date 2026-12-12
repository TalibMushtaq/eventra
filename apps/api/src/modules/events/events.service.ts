import type { EventsRepository } from "./events.repository.js";

/**
 * Business rules and transaction orchestration for events.
 *
 * The route layer is intentionally empty until the event features land.
 */
export class EventsService {
  constructor(private readonly eventsRepository: EventsRepository) {}
}
