import type { CookieOptions, Response } from "express";

export const SESSION_COOKIE_NAME = "session";

export interface SessionCookieOptions {
  secure: boolean;
  expiresAt: Date;
}

export function shouldUseSecureCookies(nodeEnv: string): boolean {
  return nodeEnv === "production";
}

function sessionCookieAttributes(secure: boolean): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
  };
}

export function createSessionCookieOptions({
  secure,
  expiresAt,
}: SessionCookieOptions): CookieOptions {
  return {
    ...sessionCookieAttributes(secure),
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

export function clearSessionCookie(response: Response, secure: boolean): void {
  response.clearCookie(SESSION_COOKIE_NAME, sessionCookieAttributes(secure));
}

export function getSessionToken(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) {
    return undefined;
  }

  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) {
      continue;
    }

    if (part.slice(0, separator).trim() !== SESSION_COOKIE_NAME) {
      continue;
    }

    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }

  return undefined;
}
