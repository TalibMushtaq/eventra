import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicEvent } from "@app/contracts";
import { EventGallery } from "../components/event-gallery";

const galleryEvent: PublicEvent = {
  id: "6f0e0e5e-7c55-4a0e-9b2d-0f1b2c3d4e5f",
  eventCode: "EVT-NOIR-01",
  name: "Midnight Noir",
  venue: "The Blue Room, Mumbai",
  category: "Concert",
  startsAt: "2026-12-19T20:00:00.000+05:30",
  ticketPriceMinor: 125_000,
  capacity: 240,
  seatsAvailable: 42,
  description: null,
  coverImageUrl: null,
  galleryImageUrls: [
    "/images/galleries/theatre/one.webp",
    "/images/galleries/theatre/two.webp",
    "/images/galleries/theatre/three.webp",
  ],
  latitude: null,
  longitude: null,
};

function renderGallery() {
  render(<EventGallery event={galleryEvent} />);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("event gallery", () => {
  it("renders one labelled button per supplied photo", () => {
    renderGallery();

    const triggers = screen.getAllByRole("button", { name: /^Open photo/ });
    expect(triggers).toHaveLength(3);
    expect(triggers[0]).toHaveAccessibleName(
      `Open photo 1 of 3 for ${galleryEvent.name}`,
    );
    expect(triggers[2]).toHaveAccessibleName(
      `Open photo 3 of 3 for ${galleryEvent.name}`,
    );
  });

  it("opens the viewer, then closes on Escape and returns focus", async () => {
    renderGallery();
    const user = userEvent.setup();
    const first = screen.getByRole("button", {
      name: `Open photo 1 of 3 for ${galleryEvent.name}`,
    });

    await user.click(first);

    expect(
      screen.getByRole("heading", { name: galleryEvent.name }),
    ).toBeInTheDocument();
    expect(
      screen.getByAltText(`${galleryEvent.name} photo 1 of 3`),
    ).toBeInTheDocument();
    expect(screen.getByText("Photo 1 of 3")).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(
      screen.queryByAltText(`${galleryEvent.name} photo 1 of 3`),
    ).not.toBeInTheDocument();
    expect(first).toHaveFocus();
  });

  it("steps between photos with Next and Previous and disables the ends", async () => {
    renderGallery();
    const user = userEvent.setup();

    await user.click(
      screen.getByRole("button", {
        name: `Open photo 1 of 3 for ${galleryEvent.name}`,
      }),
    );

    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Photo 2 of 3")).toBeInTheDocument();
    expect(
      screen.getByAltText(`${galleryEvent.name} photo 2 of 3`),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Photo 3 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByText("Photo 2 of 3")).toBeInTheDocument();
  });

  it("closes from the Close button and restores the closing trigger", async () => {
    renderGallery();
    const user = userEvent.setup();
    const second = screen.getByRole("button", {
      name: `Open photo 2 of 3 for ${galleryEvent.name}`,
    });

    await user.click(second);
    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(
      screen.queryByText("Photo 2 of 3"),
    ).not.toBeInTheDocument();
    expect(second).toHaveFocus();
  });
});
