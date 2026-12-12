import type { PrismaClient } from "@prisma/client";

/**
 * Prisma boundary for events.
 *
 * Add event queries here as the event features land; services must not import
 * Prisma directly.
 */
export class EventsRepository {
  constructor(private readonly db: PrismaClient) {}
}
