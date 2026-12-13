import { screen } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { ApiError, api } from "../../lib/api";
import { renderAppAt as renderAt } from "../../test/render-app";

beforeEach(() => {
  vi.spyOn(api.auth, "me").mockRejectedValue(
    new ApiError(401, "UNAUTHENTICATED", "Authentication required."),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("routes", () => {
  it("renders the home hero at /", async () => {
    renderAt("/");
    await screen.findByRole("link", { name: "Sign in" });

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Find your next night out.",
      }),
    ).toBeInTheDocument();
  });

  it("renders a labelled placeholder for a not-yet-built section", () => {
    renderAt("/events");

    expect(
      screen.getByRole("heading", { level: 1, name: "Discover events" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Coming in a later phase" }),
    ).toBeInTheDocument();
  });

  it("renders the recovery screen for an unknown path", () => {
    renderAt("/no-such-page");

    expect(
      screen.getByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore home" })).toHaveAttribute(
      "href",
      "/",
    );
  });
});
