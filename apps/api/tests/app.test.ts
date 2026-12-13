import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const trustedOrigin = "http://localhost:5173";

describe("app error handling", () => {
  it("returns the standard JSON 404 for unknown routes", async () => {
    const response = await request(createApp()).get("/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Route not found." },
    });
  });

  it("sets baseline security headers", async () => {
    const response = await request(createApp()).get("/does-not-exist");

    expect(response.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("returns CORS headers for trusted origins", async () => {
    const response = await request(createApp())
      .get("/does-not-exist")
      .set("Origin", trustedOrigin);

    expect(response.headers["access-control-allow-origin"]).toBe(trustedOrigin);
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
  });

  it.each(["post", "put", "patch", "delete"] as const)(
    "rejects %s mutations from untrusted origins",
    async (method) => {
      const response = await request(createApp())[method]("/api/auth/register")
        .set("Origin", "https://evil.example")
        .send({
          name: "Ada Lovelace",
          email: "ada@example.com",
          password: "correct horse battery",
        });

      expect(response.status).toBe(403);
      expect(response.body).toEqual({
        error: { code: "UNTRUSTED_ORIGIN", message: "Request origin is not allowed." },
      });
    },
  );

  it.each(["application/x-www-form-urlencoded", "text/plain", "application/xml"])(
    "rejects %s mutation bodies",
    async (contentType) => {
      const response = await request(createApp())
        .post("/api/auth/register")
        .set("Origin", trustedOrigin)
        .set("Content-Type", contentType)
        .send("payload");

      expect(response.status).toBe(415);
      expect(response.body).toEqual({
        error: {
          code: "UNSUPPORTED_MEDIA_TYPE",
          message: "Mutations must use application/json.",
        },
      });
    },
  );

  it("returns the standard envelope for malformed JSON", async () => {
    const response = await request(createApp())
      .post("/api/auth/register")
      .set("Origin", trustedOrigin)
      .set("Content-Type", "application/json")
      .send("{");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "INVALID_JSON", message: "Malformed JSON body." },
    });
  });

  it("returns the standard envelope for oversized JSON bodies", async () => {
    const response = await request(createApp())
      .post("/api/auth/register")
      .set("Origin", trustedOrigin)
      .set("Content-Type", "application/json")
      .send({
        name: "Ada Lovelace",
        email: "ada@example.com",
        password: "x".repeat(200_000),
      });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      error: { code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." },
    });
  });

  it("accepts JSON content types with parameters", async () => {
    const response = await request(createApp())
      .post("/does-not-exist")
      .set("Origin", trustedOrigin)
      .set("Content-Type", "application/json; charset=utf-8")
      .send("{}");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Route not found." },
    });
  });

  it("only allows multipart bodies on the media upload route", async () => {
    const response = await request(createApp())
      .post("/api/auth/register")
      .set("Origin", trustedOrigin)
      .field("email", "ada@example.com");

    expect(response.status).toBe(415);
    expect(response.body).toEqual({
      error: {
        code: "UNSUPPORTED_MEDIA_TYPE",
        message: "Mutations must use application/json.",
      },
    });
  });
});
