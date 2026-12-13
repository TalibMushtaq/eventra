import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, vi } from "vitest";
import { ApiError, api } from "../../lib/api";
import { renderAppAt } from "../../test/render-app";

beforeEach(() => {
  vi.spyOn(api.auth, "me").mockRejectedValue(
    new ApiError(401, "UNAUTHENTICATED", "Authentication required."),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

const renderAt = renderAppAt;

describe("RootLayout", () => {
  it("exposes the banner, main navigation, main landmark and skip link", async () => {
    renderAt("/");
    await screen.findByRole("link", { name: "Sign in" });

    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Main navigation" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveAttribute("id", "main");
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute(
      "href",
      "#main",
    );
  });

  it("marks the nav link matching the current route with aria-current", async () => {
    renderAt("/bookings");
    await screen.findByRole("link", { name: "Sign in" });

    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(nav).getByRole("link", { name: "Bookings" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      within(nav).getByRole("link", { name: "Discover" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("toggles the mobile panel and closes it after navigating", async () => {
    const user = userEvent.setup();
    renderAt("/");
    await screen.findByRole("link", { name: "Sign in" });

    const toggle = screen.getByRole("button", { name: "Open menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("navigation", { name: "Mobile navigation" }),
    ).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    const mobileNav = screen.getByRole("navigation", { name: "Mobile navigation" });
    const discover = within(mobileNav).getByRole("link", { name: "Discover" });
    expect(discover).toBeInTheDocument();

    await user.click(discover);

    expect(screen.getByRole("button", { name: "Open menu" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(
      screen.queryByRole("navigation", { name: "Mobile navigation" }),
    ).not.toBeInTheDocument();
  });
});
