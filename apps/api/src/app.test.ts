import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";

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

  it("rejects mutations from untrusted origins", async () => {
    const response = await request(createApp())
      .post("/api/auth/register")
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
  });

  it("rejects non-JSON mutation bodies", async () => {
    const response = await request(createApp())
      .post("/api/auth/register")
      .set("Origin", trustedOrigin)
      .type("form")
      .send("name=Ada");

    expect(response.status).toBe(415);
    expect(response.body).toEqual({
      error: {
        code: "UNSUPPORTED_MEDIA_TYPE",
        message: "Mutations must use application/json.",
      },
    });
  });
});
