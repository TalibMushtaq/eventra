/**
 * Transport-level failure raised by the API client.
 *
 * Expected HTTP failures carry the server's error code so callers can branch
 * on it (for example `EVENT_ALREADY_STARTED`). A status of 0 means the request
 * never produced a response, so it is a connectivity failure rather than an
 * HTTP status.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);

    // Keep the name stable across minification so logs and devtools stay useful.
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}
