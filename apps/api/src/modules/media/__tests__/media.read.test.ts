import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { disconnectPrisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import {
  PNG_BYTES,
  createMemoryStorage,
} from "../../../../tests/storage-fixture.js";

const KEY = "event-6f0e0e5e-7c55-4a0e-9b2d-0f1b2c3d4e5f.png";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

// Supertest treats image responses as binary; collect the raw bytes so the
// assertion proves the stored object is returned unchanged.
function readBinary(response: request.Response, callback: (error: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  response.on("data", (chunk: Buffer) => chunks.push(chunk));
  response.on("end", () => callback(null, Buffer.concat(chunks)));
}

describe("GET /api/media/:key", () => {
  it("serves a stored image without requiring a session", async () => {
    const storage = createMemoryStorage();
    storage.objects.set(KEY, {
      body: PNG_BYTES,
      contentType: "image/png",
      lastModified: new Date(),
    });

    const response = await request(createApp({ storage }))
      .get(`/api/media/${KEY}`)
      .buffer(true)
      .parse(readBinary);

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("image/png");
    expect(response.headers["cache-control"]).toContain("immutable");
    expect(response.body).toEqual(PNG_BYTES);
  });

  it("returns 404 for an unknown object", async () => {
    const storage = createMemoryStorage();
    const response = await request(createApp({ storage })).get(`/api/media/${KEY}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Image not found." },
    });
  });

  it("rejects malformed keys before touching storage", async () => {
    const storage = createMemoryStorage();
    storage.failGet = new Error("must not be called");
    const response = await request(createApp({ storage })).get(
      "/api/media/not-a-real-key.png",
    );

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid image key." },
    });
  });

  it("returns a sanitized 502 when storage is unavailable", async () => {
    const storage = createMemoryStorage();
    storage.failGet = new Error("socket hang up");
    const response = await request(createApp({ storage })).get(`/api/media/${KEY}`);

    expect(response.status).toBe(502);
    expect(response.body).toEqual({
      error: {
        code: "STORAGE_UNAVAILABLE",
        message: "Image storage is unavailable.",
      },
    });
    expect(JSON.stringify(response.body)).not.toContain("socket");
  });
});
