import { Prisma } from "@prisma/client";
import type { ErrorRequestHandler, RequestHandler, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "./app-error.js";

function sendError(response: Response, statusCode: number, code: string, message: string): void {
  response.status(statusCode).json({ error: { code, message } });
}

export const notFoundHandler: RequestHandler = (_request, _response, next) => {
  next(AppError.notFound("NOT_FOUND", "Route not found."));
};

export const errorHandler: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AppError) {
    sendError(response, error.statusCode, error.code, error.message);
    return;
  }

  if (error instanceof ZodError) {
    sendError(response, 400, "VALIDATION_ERROR", "Invalid request payload.");
    return;
  }

  if (error instanceof SyntaxError && "status" in error && error.status === 400) {
    sendError(response, 400, "INVALID_JSON", "Malformed JSON body.");
    return;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.too.large"
  ) {
    sendError(response, 413, "PAYLOAD_TOO_LARGE", "Request body is too large.");
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      sendError(response, 409, "CONFLICT", "A record with those values already exists.");
      return;
    }

    if (error.code === "P2003") {
      sendError(response, 409, "CONFLICT", "The operation conflicts with related records.");
      return;
    }

    if (error.code === "P2025") {
      sendError(response, 404, "NOT_FOUND", "The requested record was not found.");
      return;
    }
  }

  if (error instanceof Prisma.PrismaClientValidationError) {
    sendError(response, 400, "VALIDATION_ERROR", "Invalid request payload.");
    return;
  }

  // Never expose or log driver, query, or secret details from unexpected failures.
  console.error("Unhandled API error");
  sendError(response, 500, "INTERNAL_SERVER_ERROR", "Internal server error.");
};
