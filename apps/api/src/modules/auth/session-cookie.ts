import type { CookieOptions, Response } from "express";

export const SESSION_COOKIE_NAME = "session";

export interface SessionCookieOptions {
  secure: boolean;
  expiresAt: Date;
}

export function shouldUseSecureCookies(nodeEnv: string): boolean {
  return nodeEnv === "production";
}

export function createSessionCookieOptions({
  secure,
  expiresAt,
}: SessionCookieOptions): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    expires: expiresAt,
  };
}

export function setSessionCookie(
  response: Response,
  token: string,
  options: SessionCookieOptions,
): void {
  response.cookie(SESSION_COOKIE_NAME, token, createSessionCookieOptions(options));
}
