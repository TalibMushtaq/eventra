import type { Event, PrismaClient } from "@prisma/client";

export interface CreateEventData {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPriceMinor: number;
  capacity: number;
  seatsAvailable: number;
}

export function createEventsRepository(db: PrismaClient) {
  return {
    async createEvent(data: CreateEventData): Promise<Event> {
      return db.event.create({ data });
    },
  };
}

export type EventsRepository = ReturnType<typeof createEventsRepository>;
