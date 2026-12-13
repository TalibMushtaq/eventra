import { ApiError } from "./errors.ts";

const API_BASE_PATH = "/api";

/**
 * Request bodies accepted by the client. Plain objects and arrays are
 * JSON-serialized so endpoint callers can pass contract inputs directly;
 * FormData, Blob, URLSearchParams and strings pass through untouched.
 */
export type ApiBody = BodyInit | object | null;

export type ApiRequestInit = Omit<RequestInit, "body"> & {
  body?: ApiBody;
};

interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
  };
}

interface BuiltRequest {
  url: string;
  request: RequestInit;
}

function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  if (typeof value !== "object" || value === null || !("error" in value)) {
    return false;
  }

  const error = (value as { error: unknown }).error;

  return (
    typeof error === "object" &&
    error !== null &&
    typeof (error as { code?: unknown }).code === "string" &&
    typeof (error as { message?: unknown }).message === "string"
  );
}

/**
 * Turn a parsed error envelope into the shared `ApiError`.
 *
 * Both `fetch` and the XHR uploader use this, so a missing or malformed
 * envelope becomes the same status-derived fallback in either transport.
 */
export function apiErrorFromPayload(status: number, payload: unknown): ApiError {
  if (isErrorEnvelope(payload)) {
    return new ApiError(status, payload.error.code, payload.error.message);
  }

  return new ApiError(status, `HTTP_${status}`, "Request failed.");
}

function isPlainJsonBody(body: ApiBody | undefined): body is object {
  // Only plain objects and arrays are serialized here. Anything else (FormData,
  // Blob, URLSearchParams, strings) must reach fetch unchanged and keep its own
  // content type.
  if (body === null || body === undefined) {
    return false;
  }

  if (Array.isArray(body)) {
    return true;
  }

  return (
    typeof body === "object" && Object.getPrototypeOf(body) === Object.prototype
  );
}

function buildRequest(
  path: string,
  init: ApiRequestInit | undefined,
): BuiltRequest {
  // Callers pass paths such as "/events"; the API prefix lives in one place so
  // the Vite proxy and production deployment only have to agree on "/api".
  const url = `${API_BASE_PATH}${path.startsWith("/") ? path : `/${path}`}`;
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");

  const rawBody = init?.body;
  const serializedJson = isPlainJsonBody(rawBody);

  // A JSON content type describes bytes we serialized ourselves. Other bodies
  // must let the browser set their own content type (multipart, etc.).
  if (serializedJson || typeof rawBody === "string") {
    headers.set("Content-Type", "application/json");
  }

  const body: BodyInit | undefined = serializedJson
    ? JSON.stringify(rawBody)
    : ((rawBody as BodyInit | null | undefined) ?? undefined);

  return {
    url,
    request: {
      ...init,
      // Sessions are opaque cookies, so every request opts into credentials.
      credentials: "include",
      headers,
      body,
    },
  };
}

async function send(
  path: string,
  init: ApiRequestInit | undefined,
): Promise<Response> {
  const { url, request } = buildRequest(path, init);

  try {
    return await fetch(url, request);
  } catch {
    // fetch only rejects for transport-level failures. Normalize them so
    // callers always deal with ApiError instead of a DOMException.
    throw new ApiError(0, "NETWORK_ERROR", "Unable to reach the server.");
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  try {
    const payload: unknown = await response.json();

    return apiErrorFromPayload(response.status, payload);
  } catch {
    // Non-JSON error bodies (proxy pages, HTML) are intentionally discarded;
    // they must never be echoed back to the caller.
    return new ApiError(response.status, `HTTP_${response.status}`, "Request failed.");
  }
}

/**
 * Perform a request and validate the JSON response with the caller's parser,
 * normally a shared contract schema's `parse` method.
 *
 * The parser's own error is allowed to surface: a contract mismatch is a
 * programming error, not an API failure with an HTTP status.
 */
export async function apiFetch<T>(
  path: string,
  parse: (value: unknown) => T,
  init?: ApiRequestInit,
): Promise<T> {
  const response = await send(path, init);

  if (!response.ok) {
    throw await toApiError(response);
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch {
    throw new ApiError(
      response.status,
      "INVALID_RESPONSE",
      "Received an invalid response.",
    );
  }

  return parse(payload);
}

/**
 * Perform a request whose success carries no usable body, such as a 204 from
 * logout or a 204 from archiving an event.
 */
export async function apiSend(
  path: string,
  init?: ApiRequestInit,
): Promise<void> {
  const response = await send(path, init);

  if (!response.ok) {
    throw await toApiError(response);
  }
}
