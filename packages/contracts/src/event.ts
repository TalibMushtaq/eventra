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

export const bookTicketsSchema = z.strictObject({
  // The assessment names this field "tickets"; the stored column remains
  // ticketCount, and the actor, price, and status stay server-derived.
  tickets: z.number().int().min(1).max(POSTGRES_INTEGER_MAX),
});

/**
 * Blank form values mean "no filter", which gives search a natural reset
 * without a separate endpoint or a magic sentinel value.
 */
function blankToUndefined(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }

  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

const optionalFilter = z.preprocess(
  blankToUndefined,
  z.string().min(1).max(200).optional(),
);

const optionalTimestamp = z.preprocess(
  blankToUndefined,
  // An offset keeps the bound absolute; date-only or naive values are refused.
  z.iso.datetime({ offset: true }).optional(),
);

const optionalPrice = z.preprocess(
  blankToUndefined,
  // Query parameters arrive as strings, so coerce before bounding. Plain body
  // schemas keep z.number() because JSON already carries numbers.
  z.coerce.number().int().min(0).max(POSTGRES_INTEGER_MAX).optional(),
);

export const searchEventsQuerySchema = z
  .strictObject({
    // Name and venue are substrings, category is an exact match; the database
    // applies each with a case-insensitive comparison.
    name: optionalFilter,
    venue: optionalFilter,
    category: optionalFilter,
    from: optionalTimestamp,
    to: optionalTimestamp,
    minPriceMinor: optionalPrice,
    maxPriceMinor: optionalPrice,
  })
  .superRefine((query, context) => {
    // A half-open window with equal ends can never contain an event, so treat
    // it as a bad request along with an inverted window.
    if (query.from && query.to && Date.parse(query.from) >= Date.parse(query.to)) {
      context.addIssue({
        code: "custom",
        path: ["from"],
        message: "from must be earlier than to",
      });
    }

    // Equal price bounds are valid and mean an exact price, so only an
    // inverted range is rejected.
    if (
      query.minPriceMinor !== undefined &&
      query.maxPriceMinor !== undefined &&
      query.minPriceMinor > query.maxPriceMinor
    ) {
      context.addIssue({
        code: "custom",
        path: ["minPriceMinor"],
        message: "minPriceMinor must not exceed maxPriceMinor",
      });
    }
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

export const bookingSchema = z.strictObject({
  id: z.uuid(),
  eventId: z.uuid(),
  // Wire name per the assessment; the column stays ticketCount.
  tickets: z.number().int().min(1),
  unitPriceMinor: z.number().int().min(0),
  // BigInt cannot travel through JSON, so the total is a decimal string.
  totalPriceMinor: z.string().regex(/^\d+$/),
  status: z.enum(["CONFIRMED", "CANCELLED"]),
  bookedAt: z.iso.datetime(),
});

export const bookingResponseSchema = z.strictObject({
  booking: bookingSchema,
});

export const bookingsResponseSchema = z.strictObject({
  bookings: z.array(
    z.strictObject({
      ...bookingSchema.shape,
      event: z.strictObject({
        eventCode: z.string().min(1),
        name: z.string().min(1),
        venue: z.string().min(1),
        category: z.string().min(1),
        startsAt: z.iso.datetime(),
      }),
    }),
  ),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type AddSeatsInput = z.infer<typeof addSeatsSchema>;
export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;
export type PublicBooking = z.infer<typeof bookingSchema>;
export type BookingResponse = z.infer<typeof bookingResponseSchema>;
export type BookingsResponse = z.infer<typeof bookingsResponseSchema>;
export type PublicBookingHistory = z.infer<
  typeof bookingsResponseSchema
>["bookings"][number];
export type SearchEventsQuery = z.infer<typeof searchEventsQuerySchema>;
export type PublicEvent = z.infer<typeof eventSchema>;
export type EventResponse = z.infer<typeof eventResponseSchema>;
export type EventsResponse = z.infer<typeof eventsResponseSchema>;
