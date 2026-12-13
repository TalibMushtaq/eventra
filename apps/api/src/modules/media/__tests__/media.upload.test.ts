import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../app.js";
import { disconnectPrisma } from "../../../prisma.js";
import { resetDatabase } from "../../../../tests/database.js";
import { createSessionFixture } from "../../../../tests/session-fixture.js";
import {
  JPEG_BYTES,
  PNG_BYTES,
  SVG_BYTES,
  WEBP_BYTES,
  createMemoryStorage,
} from "../../../../tests/storage-fixture.js";

const trustedOrigin = "http://localhost:5173";
const MEDIA_URL_PATTERN = /^\/api\/media\/event-([0-9a-f-]{36})\.(jpg|png|webp)$/;

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await disconnectPrisma();
});

function uploadImage(
  app: ReturnType<typeof createApp>,
  token: string | undefined,
  bytes: Buffer,
  options: { filename?: string; contentType?: string; origin?: string | null } = {},
) {
  const agent = request(app)
    .post("/api/media")
    .attach("file", bytes, {
      filename: options.filename ?? "cover.png",
      contentType: options.contentType ?? "image/png",
    });

  if (token) {
    agent.set("Cookie", `session=${token}`);

    const origin = options.origin === undefined ? trustedOrigin : options.origin;

    if (origin !== null) {
      agent.set("Origin", origin);
    }
  }

  return agent;
}

describe("POST /api/media", () => {
  it("rejects anonymous uploads", async () => {
    const storage = createMemoryStorage();
    const response = await uploadImage(createApp({ storage }), undefined, PNG_BYTES);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Authentication required." },
    });
    expect(storage.objects.size).toBe(0);
  });

  it("rejects ordinary users", async () => {
    const storage = createMemoryStorage();
    const { token } = await createSessionFixture("USER");
    const response = await uploadImage(createApp({ storage }), token, PNG_BYTES);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: { code: "FORBIDDEN", message: "Admin access required." },
    });
    expect(storage.objects.size).toBe(0);
  });

  it("rejects a cookie-bearing upload without a trusted origin", async () => {
    const storage = createMemoryStorage();
    const { token } = await createSessionFixture("ADMIN");
    const response = await uploadImage(createApp({ storage }), token, PNG_BYTES, {
      origin: null,
    });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: { code: "UNTRUSTED_ORIGIN", message: "Request origin is not allowed." },
    });
    expect(storage.objects.size).toBe(0);
  });

  it("rejects an untrusted origin", async () => {
    const storage = createMemoryStorage();
    const { token } = await createSessionFixture("ADMIN");
    const response = await uploadImage(createApp({ storage }), token, PNG_BYTES, {
      origin: "https://evil.example",
    });

    expect(response.status).toBe(403);
    expect(storage.objects.size).toBe(0);
  });

  it.each([
    ["JPEG", JPEG_BYTES, "image/jpeg", "jpg"],
    ["PNG", PNG_BYTES, "image/png", "png"],
    ["WebP", WEBP_BYTES, "image/webp", "webp"],
  ])(
    "stores a valid %s image and returns an application-relative URL",
    async (_label, bytes, contentType, extension) => {
      const storage = createMemoryStorage();
      const { token } = await createSessionFixture("ADMIN");
      const response = await uploadImage(createApp({ storage }), token, bytes, {
        filename: `photo.${extension}`,
        contentType,
      });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        image: { url: expect.stringMatching(MEDIA_URL_PATTERN) },
      });

      const url = response.body.image.url as string;
      expect(url.endsWith(`.${extension}`)).toBe(true);

      const key = url.split("/").at(-1) ?? "";
      const stored = storage.objects.get(key);

      expect(stored).toBeDefined();
      expect(stored?.contentType).toBe(contentType);
      expect(stored?.body).toEqual(bytes);
    },
  );

  it("rejects SVG uploads", async () => {
    const storage = createMemoryStorage();
    const { token } = await createSessionFixture("ADMIN");
    const response = await uploadImage(createApp({ storage }), token, SVG_BYTES, {
      filename: "logo.svg",
      contentType: "image/svg+xml",
    });

    expect(response.status).toBe(415);
    expect(response.body).toEqual({
      error: {
        code: "UNSUPPORTED_FILE_TYPE",
        message: "Upload a JPEG, PNG or WebP image.",
      },
    });
    expect(storage.objects.size).toBe(0);
  });

  it("rejects a file whose signature does not match the declared type", async () => {
    const storage = createMemoryStorage();
    const { token } = await createSessionFixture("ADMIN");
    const response = await uploadImage(createApp({ storage }), token, PNG_BYTES, {
      filename: "mislabelled.jpg",
      contentType: "image/jpeg",
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: "INVALID_FILE_TYPE",
        message: "The file contents do not match the declared image type.",
      },
    });
    expect(storage.objects.size).toBe(0);
  });

  it("rejects a file that is too large", async () => {
    const storage = createMemoryStorage();
    const { token } = await createSessionFixture("ADMIN");
    // One byte over the shared limit is enough; the signature is irrelevant
    // because the stream limit rejects the part before validation runs.
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 1, 0xff);
    const response = await uploadImage(createApp({ storage }), token, oversized, {
      filename: "huge.jpg",
      contentType: "image/jpeg",
    });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      error: { code: "FILE_TOO_LARGE", message: "Images must be 5 MB or smaller." },
    });
    expect(storage.objects.size).toBe(0);
  });

  it("rejects a multipart request without a file", async () => {
    const storage = createMemoryStorage();
    const { token } = await createSessionFixture("ADMIN");
    const response = await request(createApp({ storage }))
      .post("/api/media")
      .set("Cookie", `session=${token}`)
      .set("Origin", trustedOrigin)
      .field("note", "no file attached");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "FILE_REQUIRED", message: "Choose an image to upload." },
    });
    expect(storage.objects.size).toBe(0);
  });

  it("creates a unique key for identical filenames", async () => {
    const storage = createMemoryStorage();
    const { token } = await createSessionFixture("ADMIN");
    const app = createApp({ storage });

    const first = await uploadImage(app, token, PNG_BYTES, {
      filename: "cover.png",
      contentType: "image/png",
    });
    const second = await uploadImage(app, token, PNG_BYTES, {
      filename: "cover.png",
      contentType: "image/png",
    });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.image.url).not.toBe(second.body.image.url);
    expect(storage.objects.size).toBe(2);
  });

  it("returns a sanitized 502 when storage is unavailable", async () => {
    const storage = createMemoryStorage();
    storage.failPut = new Error("ECONNREFUSED 127.0.0.1:9000");
    const { token } = await createSessionFixture("ADMIN");
    const response = await uploadImage(createApp({ storage }), token, PNG_BYTES);

    expect(response.status).toBe(502);
    expect(response.body).toEqual({
      error: {
        code: "STORAGE_UNAVAILABLE",
        message: "Image storage is unavailable.",
      },
    });
    expect(JSON.stringify(response.body)).not.toContain("ECONNREFUSED");
  });
});
