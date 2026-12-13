import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicEvent } from "@app/contracts";
import { ApiError, api } from "../../../lib/api";
import { formatPrice } from "../event-format";
import { EventDetailPage } from "../pages/event-detail-page";

const DESCRIPTION = "A late-night set of standards and new material.";

// Contract-shaped fixtures: the page renders only what `GET /events/:id`
// returns, so every field the layout uses is present here.
const noir: PublicEvent = {
  id: "6f0e0e5e-7c55-4a0e-9b2d-0f1b2c3d4e5f",
  eventCode: "EVT-NOIR-01",
  name: "Midnight Noir",
  venue: "The Blue Room, Mumbai",
  category: "Concert",
  startsAt: "2026-12-19T20:00:00.000+05:30",
  ticketPriceMinor: 125_000,
  capacity: 240,
  seatsAvailable: 42,
  description: DESCRIPTION,
  coverImageUrl: "/images/catalog/live-concert.webp",
  galleryImageUrls: [
    "/images/galleries/theatre/cover-wide-stage.webp",
    "/images/galleries/theatre/audience-night.webp",
  ],
  latitude: 19.0176,
  longitude: 72.8562,
};

const EVENT_ID = noir.id;

function renderPage(id = EVENT_ID) {
  render(
    <MemoryRouter initialEntries={[`/events/${id}`]}>
      <Routes>
        <Route path="/events/:id" element={<EventDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("event detail page", () => {
  it("renders the real event, its metadata and the supplied gallery", async () => {
    const get = vi.spyOn(api.events, "get").mockResolvedValue({ event: noir });

    renderPage();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Midnight Noir" }),
    ).toBeInTheDocument();

    expect(get).toHaveBeenCalledWith(EVENT_ID);
    expect(screen.getAllByText(noir.venue).length).toBeGreaterThan(0);
    expect(screen.getByText(DESCRIPTION)).toBeInTheDocument();
    expect(screen.getByText(noir.eventCode)).toBeInTheDocument();
    // The category appears as a badge and again in the information list.
    expect(screen.getAllByText(noir.category).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(formatPrice(noir.ticketPriceMinor)).length,
    ).toBeGreaterThan(0);

    expect(
      screen.getByRole("heading", { name: "Gallery" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `Open photo 1 of 2 for ${noir.name}`,
      }),
    ).toBeInTheDocument();
  });

  it("shows the loading panel before the request resolves", async () => {
    let resolve!: (value: { event: PublicEvent }) => void;
    const pending = new Promise<{ event: PublicEvent }>((done) => {
      resolve = done;
    });
    vi.spyOn(api.events, "get").mockReturnValue(pending);

    renderPage();

    expect(screen.getByText("Loading this event")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Explore events" }),
    ).toBeInTheDocument();

    await act(async () => {
      resolve({ event: noir });
    });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Midnight Noir" }),
    ).toBeInTheDocument();
  });

  it("treats a missing event as not found and links back to the catalogue", async () => {
    vi.spyOn(api.events, "get").mockRejectedValue(
      new ApiError(404, "NOT_FOUND", "Event not found."),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Event not found" }),
    ).toBeInTheDocument();

    const browse = screen.getByRole("link", {
      name: "Browse upcoming events",
    });
    expect(browse).toHaveAttribute("href", "/events");
  });

  it("offers Retry after a server failure and recovers", async () => {
    const get = vi
      .spyOn(api.events, "get")
      .mockRejectedValueOnce(
        new ApiError(500, "SERVER_ERROR", "The server failed."),
      )
      .mockResolvedValue({ event: noir });

    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not load this event right now.",
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Midnight Noir" }),
    ).toBeInTheDocument();
  });

  it("renders a past event with booking closed", async () => {
    vi.spyOn(api.events, "get").mockResolvedValue({
      event: { ...noir, startsAt: "2020-05-01T20:00:00.000Z" },
    });

    renderPage();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Midnight Noir" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(noir.venue).length).toBeGreaterThan(0);
    // The page-owned badge is stable regardless of the booking panel's copy.
    expect(screen.getAllByText("Booking closed").length).toBeGreaterThan(0);
  });

  it("omits the gallery section when the organiser supplied no photos", async () => {
    vi.spyOn(api.events, "get").mockResolvedValue({
      event: { ...noir, galleryImageUrls: [] },
    });

    renderPage();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Midnight Noir" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Gallery" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Open photo/ }),
    ).not.toBeInTheDocument();
  });

  it("uses the honest empty description instead of invented copy", async () => {
    vi.spyOn(api.events, "get").mockResolvedValue({
      event: { ...noir, description: null },
    });

    renderPage();

    expect(
      await screen.findByText(
        "The organiser has not added a description for this event yet.",
      ),
    ).toBeInTheDocument();
  });
});
