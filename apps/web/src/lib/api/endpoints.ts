import {
  bookingResponseSchema,
  bookingsResponseSchema,
  eventResponseSchema,
  eventsResponseSchema,
  meResponseSchema,
} from "@app/contracts";
import type {
  AddSeatsInput,
  BookTicketsInput,
  BookingResponse,
  BookingsResponse,
  CreateEventInput,
  EventResponse,
  EventsResponse,
  ImageUploadResponse,
  LoginInput,
  MeResponse,
  RegisterInput,
  SearchEventsQuery,
  UpdateEventInput,
} from "@app/contracts";
import { apiFetch, apiSend } from "./client.ts";
import { uploadImage, type UploadImageOptions } from "./uploads.ts";

// Search parameters are serialized in this fixed order so retries and tests
// produce identical URLs regardless of object key order.
const SEARCH_FIELDS = [
  "name",
  "venue",
  "category",
  "from",
  "to",
  "minPriceMinor",
  "maxPriceMinor",
] as const satisfies readonly (keyof SearchEventsQuery)[];

function toSearchSuffix(query: SearchEventsQuery): string {
  const params = new URLSearchParams();

  for (const field of SEARCH_FIELDS) {
    const value = query[field];

    if (value === undefined) {
      continue;
    }

    // Blank controls mean "no filter", matching the contract's preprocessor.
    if (typeof value === "string") {
      const trimmed = value.trim();

      if (trimmed === "") {
        continue;
      }

      params.set(field, trimmed);
      continue;
    }

    params.set(field, String(value));
  }

  const serialized = params.toString();

  return serialized === "" ? "" : `?${serialized}`;
}

function eventPath(id: string): string {
  return `/events/${encodeURIComponent(id)}`;
}

function bookingPath(id: string): string {
  return `/bookings/${encodeURIComponent(id)}`;
}

// Each response is parsed through the shared contract so a stale API or a
// proxy error page fails loudly instead of leaking into the UI as `any`.
const parseUser = (value: unknown): MeResponse => meResponseSchema.parse(value);
const parseEvents = (value: unknown): EventsResponse =>
  eventsResponseSchema.parse(value);
const parseEvent = (value: unknown): EventResponse =>
  eventResponseSchema.parse(value);
const parseBooking = (value: unknown): BookingResponse =>
  bookingResponseSchema.parse(value);
const parseBookings = (value: unknown): BookingsResponse =>
  bookingsResponseSchema.parse(value);

export const api = {
  auth: {
    register: (input: RegisterInput): Promise<MeResponse> =>
      apiFetch("/auth/register", parseUser, { method: "POST", body: input }),
    login: (input: LoginInput): Promise<MeResponse> =>
      apiFetch("/auth/login", parseUser, { method: "POST", body: input }),
    me: (): Promise<MeResponse> => apiFetch("/auth/me", parseUser),
    logout: (): Promise<void> =>
      apiSend("/auth/logout", { method: "POST" }),
  },
  events: {
    list: (): Promise<EventsResponse> => apiFetch("/events", parseEvents),
    search: (query: SearchEventsQuery): Promise<EventsResponse> =>
      apiFetch(`/events/search${toSearchSuffix(query)}`, parseEvents),
    get: (id: string): Promise<EventResponse> =>
      apiFetch(eventPath(id), parseEvent),
    create: (input: CreateEventInput): Promise<EventResponse> =>
      apiFetch("/events", parseEvent, { method: "POST", body: input }),
    update: (id: string, input: UpdateEventInput): Promise<EventResponse> =>
      apiFetch(eventPath(id), parseEvent, { method: "PUT", body: input }),
    addSeats: (id: string, input: AddSeatsInput): Promise<EventResponse> =>
      apiFetch(`${eventPath(id)}/add-seats`, parseEvent, {
        method: "POST",
        body: input,
      }),
    archive: (id: string): Promise<void> =>
      apiSend(eventPath(id), { method: "DELETE" }),
    book: (id: string, input: BookTicketsInput): Promise<BookingResponse> =>
      apiFetch(`${eventPath(id)}/book`, parseBooking, {
        method: "POST",
        body: input,
      }),
  },
  bookings: {
    mine: (): Promise<BookingsResponse> =>
      apiFetch("/bookings/me", parseBookings),
    cancel: (id: string): Promise<BookingResponse> =>
      apiFetch(`${bookingPath(id)}/cancel`, parseBooking, { method: "POST" }),
  },
  media: {
    // The endpoint object is the seam tests can spy on; the XHR stays inside
    // the upload helper so the rest of the client remains fetch-based.
    upload: (
      file: File,
      options?: UploadImageOptions,
    ): Promise<ImageUploadResponse> => uploadImage(file, options),
  },
};
