import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, apiSend } from "../client.ts";
import { ApiError } from "../errors.ts";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const parseValue = (value: unknown): { value: string } => {
  if (typeof value !== "object" || value === null || !("value" in value)) {
    throw new Error("unexpected payload");
  }

  return value as { value: string };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiFetch", () => {
  it("parses a successful JSON body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ value: "ok" })));

    await expect(apiFetch("/things", parseValue)).resolves.toEqual({ value: "ok" });
  });

  it("sends credentials and a JSON content type for an object body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ value: "ok" }));
    vi.stubGlobal("fetch", fetchMock);

    await apiFetch("/events", parseValue, {
      method: "POST",
      body: { name: "Gala" },
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);

    expect(url).toBe("/api/events");
    expect(init.credentials).toBe("include");
    expect(headers.get("Accept")).toBe("application/json");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(init.body).toBe(JSON.stringify({ name: "Gala" }));
  });

  it("maps an error envelope to an ApiError with the server code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(
          { error: { code: "EVENT_NOT_FOUND", message: "Event not found." } },
          404,
        ),
      ),
    );

    const error = await apiFetch("/events/missing", parseValue).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 404,
      code: "EVENT_NOT_FOUND",
      message: "Event not found.",
    });
  });

  it("falls back to a generic error for non-JSON failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<html>upstream unavailable</html>", {
          status: 502,
          headers: { "Content-Type": "text/html" },
        }),
      ),
    );

    const error = await apiFetch("/events", parseValue).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 502, code: "HTTP_502" });
    expect((error as ApiError).message).toBe("Request failed.");
    expect((error as ApiError).message).not.toContain("html");
  });

  it("maps a fetch rejection to NETWORK_ERROR", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );

    await expect(apiFetch("/events", parseValue)).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
    });
  });

  it("rejects a body the parser does not accept", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ nope: true })));

    await expect(apiFetch("/things", parseValue)).rejects.toThrow(
      "unexpected payload",
    );
  });
});

describe("apiSend", () => {
  it("treats 204 No Content as success", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      apiSend("/auth/logout", { method: "POST" }),
    ).resolves.toBeUndefined();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/auth/logout");
    expect(init.credentials).toBe("include");
  });

  it("treats an empty 200 body as success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 200 })),
    );

    await expect(apiSend("/events/1")).resolves.toBeUndefined();
  });
});
