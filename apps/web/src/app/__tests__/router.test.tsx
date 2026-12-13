import { render, screen } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { routes } from "../router";

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
}

describe("routes", () => {
  it("renders the home hero at /", () => {
    renderAt("/");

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
