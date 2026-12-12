import { Prisma } from "@prisma/client";
import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppError } from "../../src/errors/app-error.js";
import { errorHandler, notFoundHandler } from "../../src/errors/error-handler.js";

function appThrowing(error: unknown) {
  const app = express();
  app.get("/boom", () => {
    throw error;
  });
  app.use(errorHandler);
  return app;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("centralized error handling", () => {
  it.each([
    { error: AppError.badRequest("BAD_REQUEST", "Bad input."), status: 400, code: "BAD_REQUEST" },
    {
      error: AppError.unauthorized("UNAUTHORIZED", "Authentication required."),
      status: 401,
      code: "UNAUTHORIZED",
    },
    { error: AppError.forbidden("FORBIDDEN", "Access denied."), status: 403, code: "FORBIDDEN" },
    { error: AppError.notFound("NOT_FOUND", "Missing record."), status: 404, code: "NOT_FOUND" },
    { error: AppError.conflict("CONFLICT", "State conflict."), status: 409, code: "CONFLICT" },
  ])("maps AppError $code to $status", async ({ error, status, code }) => {
    const response = await request(appThrowing(error)).get("/boom");

    expect(response.status).toBe(status);
    expect(response.body).toEqual({ error: { code, message: error.message } });
  });

  it("maps Zod validation errors to 400", async () => {
    const result = z.object({ name: z.string() }).safeParse({});
    if (result.success) {
      throw new Error("Expected validation to fail");
    }

    const response = await request(appThrowing(result.error)).get("/boom");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid request payload." },
    });
  });

  it.each([
    { prismaCode: "P2002", status: 409, code: "CONFLICT" },
    { prismaCode: "P2003", status: 409, code: "CONFLICT" },
    { prismaCode: "P2025", status: 404, code: "NOT_FOUND" },
  ])("maps Prisma $prismaCode to $status", async ({ prismaCode, status, code }) => {
    const error = new Prisma.PrismaClientKnownRequestError("constraint failed", {
      code: prismaCode,
      clientVersion: "6.19.3",
    });

    const response = await request(appThrowing(error)).get("/boom");

    expect(response.status).toBe(status);
    expect(response.body).toEqual({ error: { code, message: expect.any(String) } });
  });

  it("sanitizes unexpected errors as a 500", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await request(appThrowing(new Error("secret database detail"))).get("/boom");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: "INTERNAL_SERVER_ERROR", message: "Internal server error." },
    });
    expect(JSON.stringify(response.body)).not.toContain("secret");

    const logged = consoleError.mock.calls.flat().map(String).join(" ");
    expect(logged).not.toContain("secret database detail");
    expect(consoleError).toHaveBeenCalled();
  });

  it("turns unmatched routes into the standard 404 envelope", async () => {
    const app = express();
    app.use(notFoundHandler);
    app.use(errorHandler);

    const response = await request(app).get("/missing");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Route not found." },
    });
  });

  it("maps malformed JSON bodies to 400", async () => {
    const app = express();
    app.use(express.json());
    app.post("/json", (_request, response) => {
      response.json({ ok: true });
    });
    app.use(errorHandler);

    const response = await request(app)
      .post("/json")
      .set("Content-Type", "application/json")
      .send("{");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "INVALID_JSON", message: "Malformed JSON body." },
    });
  });
});
