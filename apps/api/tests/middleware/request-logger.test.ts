import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRequestLogger } from "../../src/middleware/request-logger.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("request logger", () => {
  it("logs only safe request metadata", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const app = express();
    app.use(express.json());
    app.use(createRequestLogger({ enabled: true }));
    app.post("/login", (_request, response) => {
      response.status(201).json({ ok: true });
    });

    await request(app)
      .post("/login?token=query-secret")
      .set("Cookie", "session=super-secret-cookie")
      .set("Authorization", "Bearer super-secret-token")
      .send({ email: "ada@example.com", password: "super-secret-password" });
    await new Promise((resolve) => setImmediate(resolve));

    const output = info.mock.calls.map((args) => args.join(" ")).join("\n");

    expect(output).toContain('"method":"POST"');
    expect(output).toContain('"path":"/login"');
    expect(output).toContain('"status":201');

    for (const secret of [
      "super-secret-password",
      "super-secret-cookie",
      "super-secret-token",
      "query-secret",
    ]) {
      expect(output).not.toContain(secret);
    }
  });

  it("stays silent when disabled", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const app = express();
    app.use(createRequestLogger({ enabled: false }));
    app.get("/", (_request, response) => {
      response.send("ok");
    });

    await request(app).get("/");
    await new Promise((resolve) => setImmediate(resolve));

    expect(info).not.toHaveBeenCalled();
  });
});
