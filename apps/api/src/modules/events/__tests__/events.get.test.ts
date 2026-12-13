import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { disconnectPrisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { seedEvent } from "../../../../tests/event-fixture.js";
import { createSessionFixture } from "../../../../tests/session-fixture.js";

const trustedOrigin = "http://localhost:5173";
const HOUR_MS = 60 * 60 * 1000;

const eventPayload = {
  eventCode: "GET-DETAIL",
  name: "Metadata Gala",
  venue: "Grand Hall",
  category: "Concert",
  startsAt: "2030-06-01T19:30:00+05:30",
  ticketPriceMinor: 49950,
  capacity: 120,
  description: "An evening of live music with an opening act.",
  coverImageUrl: "/images/catalog/live-concert.webp",
  galleryImageUrls: [
    "/images/catalog/live-concert.webp",
    "https://cdn.example.com/gallery/one.webp",
  ],
  latitude: 12.9716,
  longitude: 77.5946,
};

// Every public event field, and nothing else: internal columns such as
// deletedAt must never appear on the wire.
const publicEventKeys = [
  "capacity",
  "category",
  "coverImageUrl",
  "description",
  "eventCode",
  "galleryImageUrls",
  "id",
  "latitude",
  "longitude",
  "name",
  "seatsAvailable",
  "startsAt",
  "ticketPriceMinor",
  "venue",
];

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

function getEvent(id: string, token?: string) {
  const agent = request(createApp()).get(`/api/events/${id}`);

  if (token) {
    agent.set("Cookie", `session=${token}`);
  }

  return agent;
}

function postEvent(body: unknown, token: string) {
  return request(createApp())
    .post("/api/events")
    .set("Cookie", `session=${token}`)
    // Cookie-bearing mutations must identify a trusted origin.
    .set("Origin", trustedOrigin)
    .send(body as object);
}

describe("GET /api/events/:id", () => {
  it("rejects anonymous access", async () => {
    const event = await seedEvent(new Date(Date.now() + HOUR_MS));

    const response = await getEvent(event.id);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Authentication required." },
    });
  });

  it("returns the public event shape with metadata", async () => {
    const admin = await createSessionFixture("ADMIN");
    const created = await postEvent(eventPayload, admin.token);
    expect(created.status).toBe(201);

    const { token } = await createSessionFixture("USER");

    const response = await getEvent(created.body.event.id, token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      event: {
        id: created.body.event.id,
        eventCode: "GET-DETAIL",
        name: "Metadata Gala",
        venue: "Grand Hall",
        category: "Concert",
        // The supplied +05:30 offset resolves to this instant.
        startsAt: "2030-06-01T14:00:00.000Z",
        ticketPriceMinor: 49950,
        capacity: 120,
        seatsAvailable: 120,
        description: eventPayload.description,
        coverImageUrl: eventPayload.coverImageUrl,
        galleryImageUrls: eventPayload.galleryImageUrls,
        latitude: eventPayload.latitude,
        longitude: eventPayload.longitude,
      },
    });
  });

  it("returns 404 for an unknown id", async () => {
    const { token } = await createSessionFixture("USER");

    const response = await getEvent(randomUUID(), token);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Event not found." },
    });
  });

  it("returns 404 for an archived event", async () => {
    const { token } = await createSessionFixture("USER");
    const event = await seedEvent(new Date(Date.now() + HOUR_MS), {
      eventCode: "ARCHIVED",
      deletedAt: new Date(),
    });

    const response = await getEvent(event.id, token);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Event not found." },
    });
  });

  it("returns a started event because only archived events are excluded", async () => {
    const { token } = await createSessionFixture("USER");
    const event = await seedEvent(new Date(Date.now() - HOUR_MS), {
      eventCode: "STARTED",
    });

    const response = await getEvent(event.id, token);

    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({
      id: event.id,
      eventCode: "STARTED",
      // Seeded rows without metadata still serialize the defaults.
      description: null,
      coverImageUrl: null,
      galleryImageUrls: [],
      latitude: null,
      longitude: null,
    });
  });

  it("rejects a malformed id", async () => {
    const { token } = await createSessionFixture("USER");

    const response = await getEvent("not-a-uuid", token);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request payload." },
    });
  });

  it("exposes exactly the public event fields", async () => {
    const admin = await createSessionFixture("ADMIN");
    const created = await postEvent(eventPayload, admin.token);
    expect(created.status).toBe(201);

    const { token } = await createSessionFixture("USER");

    const response = await getEvent(created.body.event.id, token);

    expect(response.status).toBe(200);
    expect(Object.keys(response.body.event).sort()).toEqual(publicEventKeys);
    expect(response.body.event).not.toHaveProperty("deletedAt");
    expect(response.body.event).not.toHaveProperty("createdAt");
  });
});
