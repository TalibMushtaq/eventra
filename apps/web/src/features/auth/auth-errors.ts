import { ApiError } from "../../lib/api";

/**
 * Translate API failures into copy a person can act on. Unknown failures stay
 * generic so server internals never reach the page.
 */
export function signInErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Something went wrong. Try again.";
  }

  if (error.status === 401 || error.code === "INVALID_CREDENTIALS") {
    return "Email or password is incorrect.";
  }

  if (error.status === 429) {
    return "Too many attempts. Wait a moment and try again.";
  }

  if (error.status === 0) {
    return "Cannot reach the server. Check your connection and try again.";
  }

  return error.message || "Something went wrong. Try again.";
}

export function registerErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Something went wrong. Try again.";
  }

  if (error.status === 409 || error.code === "EMAIL_IN_USE") {
    return "An account with that email already exists.";
  }

  if (error.status === 0) {
    return "Cannot reach the server. Check your connection and try again.";
  }

  return error.message || "Something went wrong. Try again.";
}

/**
 * Only allow same-site absolute paths in the post-login redirect. A value like
 * `//evil.example` would otherwise leave the site.
 */
export function safeRedirect(target: string | undefined): string {
  if (!target || !target.startsWith("/") || target.startsWith("//")) {
    return "/";
  }

  return target;
}
