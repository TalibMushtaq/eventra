import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { StatePanel } from "../state-panel";

describe("StatePanel", () => {
  it("announces errors as alerts and renders the action content", () => {
    render(
      <StatePanel
        tone="error"
        title="We could not load these events"
        description="Check your connection and try again."
        action={<button type="button">Retry</button>}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "We could not load these events",
    );
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("announces loading politely and never as an alert", () => {
    render(<StatePanel tone="loading" title="Loading events" />);

    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
