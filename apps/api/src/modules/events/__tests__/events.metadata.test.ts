import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { disconnectPrisma, prisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { seedEvent } from "../../../../tests/event-fixture.js";
import { createSessionFixture } from "../../../../tests/session-fixture.js";

const trustedOrigin = "http://localhost:5173";
const HOUR_MS = 60 * 60 * 1000;
const future = (offsetMs: number) => new Date(Date.now() + offsetMs);

// The required editable fields stay mandatory on PUT, so both create and
// update payloads are built from the same canonical values.
const editable = {
  eventCode: "METADATA-GALA",
  name: "Metadata Gala",
  venue: "Grand Hall",
  category: "Concert",
  startsAt: "2030-06-01T19:30:00+05:30",
  ticketPriceMinor: 49950,
};

const baseEvent = { ...editable, capacity: 120 };

const fullMetadata = {
  description: "An evening of live music with an opening act.",
  coverImageUrl: "/images/catalog/live-concert.webp",
  galleryImageUrls: [
    "/images/catalog/live-concert.webp",
    "https://cdn.example.com/gallery/one.webp",
  ],
  latitude: 12.9716,
  longitude: 77.5946,
};

// Every event response must carry the metadata keys even when nothing was set.
const emptyMetadata = {
  description: null,
  coverImageUrl: null,
  galleryImageUrls: [],
  latitude: null,
  longitude: null,
};

interface EventMetadataRow {
  description: string | null;
  coverImageUrl: string | null;
  galleryImageUrls: string[];
  latitude: number | null;
  longitude: number | null;
}

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

/**
 * Read the metadata columns directly so the tests prove persistence instead of
 * echoing the handler's own response back to itself.
 */
async function storedMetadata(id: string): Promise<EventMetadataRow | undefined> {
  const [row] = await prisma.$queryRaw<EventMetadataRow[]>`
    SELECT description,
           "coverImageUrl",
           "galleryImageUrls",
           latitude,
           longitude
    FROM "Event"
    WHERE id = ${id}::uuid
  `;

  return row;
}

function postEvent(
  body: unknown,
  token?: string,
  app: ReturnType<typeof createApp> = createApp(),
) {
  const agent = request(app).post("/api/events");

  if (token) {
    agent.set("Cookie", `session=${token}`);
    // Cookie-bearing mutations must identify a trusted origin.
    agent.set("Origin", trustedOrigin);
  }

  return agent.send(body as object);
}

function putEvent(
  id: string,
  body: unknown,
  token?: string,
  app: ReturnType<typeof createApp> = createApp(),
) {
  const agent = request(app).put(`/api/events/${id}`);

  if (token) {
    agent.set("Cookie", `session=${token}`);
    agent.set("Origin", trustedOrigin);
  }

  return agent.send(body as object);
}

function expectValidationError(response: { status: number; body: unknown }) {
  expect(response.status).toBe(400);
  expect(response.body).toEqual({
    error: { code: "VALIDATION_ERROR", message: "Invalid request payload." },
  });
}

describe("event metadata on POST /api/events", () => {
  it("creates an event with full metadata and stores every field", async () => {
    const { token } = await createSessionFixture("ADMIN");

    const response = await postEvent({ ...baseEvent, ...fullMetadata }, token);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      event: {
        id: expect.any(String),
        eventCode: "METADATA-GALA",
        name: "Metadata Gala",
        venue: "Grand Hall",
        category: "Concert",
        // The supplied +05:30 offset is preserved as the same instant.
        startsAt: "2030-06-01T14:00:00.000Z",
        ticketPriceMinor: 49950,
        capacity: 120,
        seatsAvailable: 120,
        ...fullMetadata,
      },
    });

    const stored = await storedMetadata(response.body.event.id);
    expect(stored?.description).toBe(fullMetadata.description);
    expect(stored?.coverImageUrl).toBe(fullMetadata.coverImageUrl);
    expect(stored?.galleryImageUrls).toEqual(fullMetadata.galleryImageUrls);
    expect(Number(stored?.latitude)).toBe(fullMetadata.latitude);
    expect(Number(stored?.longitude)).toBe(fullMetadata.longitude);
  });

  it("creates an event without metadata for backward compatibility", async () => {
    const { token } = await createSessionFixture("ADMIN");

    const response = await postEvent(baseEvent, token);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      event: {
        id: expect.any(String),
        eventCode: "METADATA-GALA",
        name: "Metadata Gala",
        venue: "Grand Hall",
        category: "Concert",
        startsAt: "2030-06-01T14:00:00.000Z",
        ticketPriceMinor: 49950,
        capacity: 120,
        seatsAvailable: 120,
        description: null,
        coverImageUrl: null,
        galleryImageUrls: [],
        latitude: null,
        longitude: null,
      },
    });

    const stored = await storedMetadata(response.body.event.id);
    expect(stored?.description).toBeNull();
    expect(stored?.coverImageUrl).toBeNull();
    expect(stored?.galleryImageUrls).toEqual([]);
    expect(stored?.latitude).toBeNull();
    expect(stored?.longitude).toBeNull();
  });

  it.each([
    { url: "javascript:alert(1)", field: "coverImageUrl" as const },
    { url: "data:image/png;base64,AAAA", field: "galleryImageUrls" as const },
    { url: "file:///etc/passwd", field: "coverImageUrl" as const },
    { url: "//evil.example/x.webp", field: "galleryImageUrls" as const },
    { url: "/../secret.webp", field: "coverImageUrl" as const },
    { url: "images/no-leading-slash.webp", field: "galleryImageUrls" as const },
    // Backslash, control-character and dot-segment origin escapes.
    { url: "/\\evil.example/x.webp", field: "coverImageUrl" as const },
    { url: "/\t/evil.example/x.webp", field: "galleryImageUrls" as const },
    { url: "/images/catalog/../secret.webp", field: "coverImageUrl" as const },
    // Query, fragment and authority tricks on otherwise valid schemes.
    { url: "/images/catalog/live-concert.webp?x=1", field: "galleryImageUrls" as const },
    { url: "/images/catalog/live-concert.webp#frame", field: "coverImageUrl" as const },
    { url: "https:evil.example/x.webp", field: "coverImageUrl" as const },
    { url: "https://user:pass@cdn.example.com/x.webp", field: "galleryImageUrls" as const },
  ])("rejects the unsafe image URL $url in $field", async ({ url, field }) => {
    const { token } = await createSessionFixture("ADMIN");

    // Split across both image fields so cover and gallery share the same rules.
    const body =
      field === "coverImageUrl"
        ? { ...baseEvent, coverImageUrl: url }
        : { ...baseEvent, galleryImageUrls: [url] };

    const response = await postEvent(body, token);

    expectValidationError(response);
    expect(await prisma.event.count()).toBe(0);
  });

  it("accepts absolute http and https image URLs", async () => {
    const { token } = await createSessionFixture("ADMIN");

    const http = await postEvent(
      {
        ...baseEvent,
        eventCode: "HTTP-COVER",
        coverImageUrl: "http://cdn.example.com/cover.webp",
      },
      token,
    );

    expect(http.status).toBe(201);
    expect(http.body.event.coverImageUrl).toBe("http://cdn.example.com/cover.webp");
    expect((await storedMetadata(http.body.event.id))?.coverImageUrl).toBe(
      "http://cdn.example.com/cover.webp",
    );

    const https = await postEvent(
      {
        ...baseEvent,
        eventCode: "HTTPS-GALLERY",
        galleryImageUrls: ["https://cdn.example.com/gallery/one.webp"],
      },
      token,
    );

    expect(https.status).toBe(201);
    expect(https.body.event.galleryImageUrls).toEqual([
      "https://cdn.example.com/gallery/one.webp",
    ]);
    expect((await storedMetadata(https.body.event.id))?.galleryImageUrls).toEqual([
      "https://cdn.example.com/gallery/one.webp",
    ]);

    // Schemes are case-insensitive; URL parsing normalizes the protocol.
    const uppercase = await postEvent(
      {
        ...baseEvent,
        eventCode: "UPPERCASE-COVER",
        coverImageUrl: "HTTPS://CDN.EXAMPLE.COM/cover.webp",
      },
      token,
    );

    expect(uppercase.status).toBe(201);
    expect(uppercase.body.event.coverImageUrl).toBe(
      "HTTPS://CDN.EXAMPLE.COM/cover.webp",
    );
  });

  it.each([
    {
      label: "a description over 2000 characters",
      body: { ...baseEvent, description: "a".repeat(2001) },
    },
    {
      label: "a gallery of nine images",
      body: {
        ...baseEvent,
        galleryImageUrls: Array.from(
          { length: 9 },
          (_unused, index) => `/images/catalog/event-${index}.webp`,
        ),
      },
    },
    {
      label: "an image URL over 2048 characters",
      // 24 characters of scheme and host plus 2048 padding exceeds the limit.
      body: { ...baseEvent, coverImageUrl: `https://cdn.example.com/${"a".repeat(2048)}` },
    },
  ])("rejects $label", async ({ body }) => {
    const { token } = await createSessionFixture("ADMIN");

    const response = await postEvent(body, token);

    expectValidationError(response);
    expect(await prisma.event.count()).toBe(0);
  });

  it.each([
    {
      label: "a latitude above 90",
      coordinates: { latitude: 90.1, longitude: 10 },
    },
    {
      label: "a latitude below -90",
      coordinates: { latitude: -90.1, longitude: 10 },
    },
    {
      label: "a longitude above 180",
      coordinates: { latitude: 10, longitude: 180.1 },
    },
    {
      label: "a longitude below -180",
      coordinates: { latitude: 10, longitude: -180.1 },
    },
    {
      label: "a latitude without a longitude",
      coordinates: { latitude: 10 },
    },
    {
      label: "a longitude without a latitude",
      coordinates: { longitude: 10 },
    },
    {
      label: "a mixed null and number coordinate pair",
      coordinates: { latitude: null, longitude: 12.5 },
    },
  ])("rejects $label", async ({ coordinates }) => {
    const { token } = await createSessionFixture("ADMIN");

    const response = await postEvent({ ...baseEvent, ...coordinates }, token);

    expectValidationError(response);
    expect(await prisma.event.count()).toBe(0);
  });
});

describe("event metadata on PUT /api/events/:id", () => {
  it("updates metadata and persists the new values", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(24 * HOUR_MS), {
      eventCode: "UPDATE-METADATA",
    });

    const response = await putEvent(
      event.id,
      { ...editable, eventCode: "UPDATE-METADATA", ...fullMetadata },
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      event: {
        id: event.id,
        eventCode: "UPDATE-METADATA",
        name: "Metadata Gala",
        venue: "Grand Hall",
        category: "Concert",
        startsAt: "2030-06-01T14:00:00.000Z",
        ticketPriceMinor: 49950,
        capacity: 10,
        seatsAvailable: 10,
        ...fullMetadata,
      },
    });

    const stored = await storedMetadata(event.id);
    expect(stored?.description).toBe(fullMetadata.description);
    expect(stored?.coverImageUrl).toBe(fullMetadata.coverImageUrl);
    expect(stored?.galleryImageUrls).toEqual(fullMetadata.galleryImageUrls);
    expect(Number(stored?.latitude)).toBe(fullMetadata.latitude);
    expect(Number(stored?.longitude)).toBe(fullMetadata.longitude);
  });

  it("clears metadata when the fields are explicitly null or empty", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const created = await postEvent({ ...baseEvent, ...fullMetadata }, token);
    expect(created.status).toBe(201);

    const response = await putEvent(
      created.body.event.id,
      { ...editable, ...emptyMetadata },
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      event: {
        id: created.body.event.id,
        eventCode: "METADATA-GALA",
        name: "Metadata Gala",
        venue: "Grand Hall",
        category: "Concert",
        startsAt: "2030-06-01T14:00:00.000Z",
        ticketPriceMinor: 49950,
        capacity: 120,
        seatsAvailable: 120,
        ...emptyMetadata,
      },
    });

    const stored = await storedMetadata(created.body.event.id);
    expect(stored?.description).toBeNull();
    expect(stored?.coverImageUrl).toBeNull();
    expect(stored?.galleryImageUrls).toEqual([]);
    expect(stored?.latitude).toBeNull();
    expect(stored?.longitude).toBeNull();
  });

  it.each([
    { label: "latitude alone", body: { latitude: null } },
    { label: "longitude alone", body: { longitude: 77.5 } },
  ])("rejects a partial coordinate pair on update: $label", async ({ body }) => {
    const { token } = await createSessionFixture("ADMIN");
    const event = await seedEvent(future(24 * HOUR_MS), {
      eventCode: "PARTIAL-PAIR",
    });

    const response = await putEvent(event.id, { ...editable, ...body }, token);

    expectValidationError(response);

    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(stored.latitude).toBeNull();
    expect(stored.longitude).toBeNull();
  });

  it("preserves metadata when the keys are absent from the update", async () => {
    const { token } = await createSessionFixture("ADMIN");
    const created = await postEvent({ ...baseEvent, ...fullMetadata }, token);
    expect(created.status).toBe(201);

    // Only the required editable fields travel; absent metadata means "keep".
    const response = await putEvent(
      created.body.event.id,
      { ...editable, name: "Renamed Gala" },
      token,
    );

    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({ name: "Renamed Gala", ...fullMetadata });

    const stored = await storedMetadata(created.body.event.id);
    expect(stored?.description).toBe(fullMetadata.description);
    expect(stored?.coverImageUrl).toBe(fullMetadata.coverImageUrl);
    expect(stored?.galleryImageUrls).toEqual(fullMetadata.galleryImageUrls);
    expect(Number(stored?.latitude)).toBe(fullMetadata.latitude);
    expect(Number(stored?.longitude)).toBe(fullMetadata.longitude);
  });
});

describe("event metadata in event collections", () => {
  it("includes metadata in the list and search responses", async () => {
    const admin = await createSessionFixture("ADMIN");
    const created = await postEvent({ ...baseEvent, ...fullMetadata }, admin.token);
    expect(created.status).toBe(201);

    const { token } = await createSessionFixture("USER");

    const listed = await request(createApp())
      .get("/api/events")
      .set("Cookie", `session=${token}`);

    expect(listed.status).toBe(200);
    expect(listed.body.events).toEqual([
      expect.objectContaining({ id: created.body.event.id, ...fullMetadata }),
    ]);

    const searched = await request(createApp())
      .get("/api/events/search?name=metadata")
      .set("Cookie", `session=${token}`);

    expect(searched.status).toBe(200);
    expect(searched.body.events).toEqual([
      expect.objectContaining({ id: created.body.event.id, ...fullMetadata }),
    ]);
  });
});
