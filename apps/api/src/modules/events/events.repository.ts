import { Prisma, type Event, type PrismaClient } from "@prisma/client";
import { EventCodeInUseError } from "./events.errors.js";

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
      try {
        return await db.event.create({ data });
      } catch (error) {
        // The unique index is the source of truth, so collisions are detected
        // on insert rather than by a pre-read that could race. Archived rows
        // keep their code, and they hit the same constraint.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new EventCodeInUseError();
        }

        throw error;
      }
    },

    async findUpcomingEvents(now: Date): Promise<Event[]> {
      return db.event.findMany({
        // Archived rows are hidden but keep their code for history joins.
        // Availability is intentionally unfiltered: sold-out events still show.
        where: { deletedAt: null, startsAt: { gt: now } },
        // Equal start instants fall back to id so paging and tests are stable.
        orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      });
    },
  };
}

export type EventsRepository = ReturnType<typeof createEventsRepository>;
