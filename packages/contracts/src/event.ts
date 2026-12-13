import { z } from "zod";

/**
 * Browser-safe event contracts shared by the API and frontend.
 *
 * Keep this file free of Node-only APIs, Prisma, and secrets.
 */

// Event columns are PostgreSQL INTEGER, so reject values the database cannot
// store instead of turning a driver overflow into a 500 response.
export const POSTGRES_INTEGER_MAX = 2_147_483_647;

const trimmedText = (maxLength: number) =>
  z.preprocess(
    (value) => (typeof value === "string" ? value.trim() : value),
    z.string().min(1).max(maxLength),
  );

/**
 * Codes are canonicalized before they reach the database, where a check
 * constraint enforces the same trim-and-uppercase form. Canonical storage
 * makes uniqueness case- and surrounding-space-insensitive.
 */
export const eventCodeSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toUpperCase() : value),
  z.string().min(1).max(64),
);

export const createEventSchema = z.strictObject({
  eventCode: eventCodeSchema,
  name: trimmedText(200),
  venue: trimmedText(200),
  category: trimmedText(100),
  // Requiring an offset keeps the stored instant independent of the server's
  // zone and of the client's local time.
  startsAt: z.iso.datetime({ offset: true }),
  ticketPriceMinor: z.number().int().min(0).max(POSTGRES_INTEGER_MAX),
  // Capacity is the only inventory field a client may set. Availability is
  // derived by the service so the two counters cannot be initialized apart.
  capacity: z.number().int().min(1).max(POSTGRES_INTEGER_MAX),
});

export const updateEventSchema = z.strictObject({
  eventCode: eventCodeSchema,
  name: trimmedText(200),
  venue: trimmedText(200),
  category: trimmedText(100),
  startsAt: z.iso.datetime({ offset: true }),
  // Inventory is absent on purpose: capacity and availability change only
  // through dedicated operations, and strictObject rejects any attempt.
  ticketPriceMinor: z.number().int().min(0).max(POSTGRES_INTEGER_MAX),
});

export const addSeatsSchema = z.strictObject({
  // Field name follows the documented addition payload: {"seats": 50}.
  seats: z.number().int().min(1).max(POSTGRES_INTEGER_MAX),
});

/**
 * Blank form values mean "no filter", which gives search a natural reset
 * without a separate endpoint or a magic sentinel value.
 */
const optionalFilter = z.preprocess(
  (value) => {
    if (typeof value !== "string") {
      return value;
    }

    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  },
  z.string().min(1).max(200).optional(),
);

export const searchEventsQuerySchema = z.strictObject({
  // Name and venue are substrings, category is an exact match; the database
  // applies each with a case-insensitive comparison.
  name: optionalFilter,
  venue: optionalFilter,
  category: optionalFilter,
});

export const eventSchema = z.strictObject({
  id: z.uuid(),
  eventCode: z.string().min(1),
  name: z.string().min(1),
  venue: z.string().min(1),
  category: z.string().min(1),
  startsAt: z.iso.datetime(),
  ticketPriceMinor: z.number().int().min(0),
  capacity: z.number().int().min(1),
  seatsAvailable: z.number().int().min(0),
});

export const eventResponseSchema = z.strictObject({
  event: eventSchema,
});

/** Collections are wrapped so pagination metadata can be added later. */
export const eventsResponseSchema = z.strictObject({
  events: z.array(eventSchema),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type AddSeatsInput = z.infer<typeof addSeatsSchema>;
export type SearchEventsQuery = z.infer<typeof searchEventsQuerySchema>;
export type PublicEvent = z.infer<typeof eventSchema>;
export type EventResponse = z.infer<typeof eventResponseSchema>;
export type EventsResponse = z.infer<typeof eventsResponseSchema>;
