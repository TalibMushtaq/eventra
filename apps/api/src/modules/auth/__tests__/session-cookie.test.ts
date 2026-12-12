import { describe, expect, it } from "vitest";
import {
  SESSION_COOKIE_NAME,
  createSessionCookieOptions,
  getSessionToken,
  shouldUseSecureCookies,
} from "../session-cookie.js";

const expiresAt = new Date("2026-01-02T00:00:00.000Z");

describe("session cookie configuration", () => {
  it("uses the session name and a host-only HttpOnly Lax cookie with the session expiry", () => {
    expect(SESSION_COOKIE_NAME).toBe("session");
    expect(createSessionCookieOptions({ secure: false, expiresAt })).toEqual({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: false,
      expires: expiresAt,
    });
  });

  it("enables Secure only in production", () => {
    expect(shouldUseSecureCookies("production")).toBe(true);
    expect(shouldUseSecureCookies("development")).toBe(false);
    expect(shouldUseSecureCookies("test")).toBe(false);
  });

  it("extracts the session token and rejects malformed cookies", () => {
    expect(getSessionToken("theme=dark; session=abc.def; other=1")).toBe("abc.def");
    expect(getSessionToken(undefined)).toBeUndefined();
    expect(getSessionToken("session=%E0%A4%A")).toBeUndefined();
  });
});
