import { describe, expect, it } from "vitest";
import { ApiError } from "../../../lib/api";
import {
  registerErrorMessage,
  safeRedirect,
  signInErrorMessage,
} from "../auth-errors";

describe("auth error and redirect helpers", () => {
  it("keeps same-site redirect targets and rejects external ones", () => {
    expect(safeRedirect("/bookings?tab=upcoming")).toBe("/bookings?tab=upcoming");
    expect(safeRedirect(undefined)).toBe("/");
    expect(safeRedirect("//evil.example/steal")).toBe("/");
    expect(safeRedirect("https://evil.example/steal")).toBe("/");
    expect(safeRedirect("bookings")).toBe("/");
  });

  it("maps sign-in failures to actionable copy", () => {
    expect(
      signInErrorMessage(new ApiError(401, "INVALID_CREDENTIALS", "raw")),
    ).toBe("Email or password is incorrect.");
    expect(signInErrorMessage(new ApiError(429, "TOO_MANY_REQUESTS", "raw"))).toBe(
      "Too many attempts. Wait a moment and try again.",
    );
    expect(signInErrorMessage(new ApiError(0, "NETWORK_ERROR", "raw"))).toBe(
      "Cannot reach the server. Check your connection and try again.",
    );
    expect(signInErrorMessage(new Error("boom"))).toBe(
      "Something went wrong. Try again.",
    );
  });

  it("maps a duplicate registration to a clear message", () => {
    expect(
      registerErrorMessage(new ApiError(409, "EMAIL_IN_USE", "raw")),
    ).toBe("An account with that email already exists.");
  });
});
