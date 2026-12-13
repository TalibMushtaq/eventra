import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicEvent, PublicUser } from "@app/contracts";
import { ApiError, api } from "../../../lib/api";
import { AuthProvider } from "../../auth/auth-provider";
import { formatPrice } from "../event-format";
import { HomePage } from "../pages/home-page";

const baseUser: PublicUser = {
  id: "123e4567-e89b-42d3-a456-426614174000",
  name: "Ada Lovelace",
  email: "ada@example.com",
  role: "USER",
  createdAt: "2026-01-01T00:00:00.000Z",
};

// Real-shaped contract records live only here; the page never invents events.
const concert: PublicEvent = {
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
  galleryImageUrls: [],
  latitude: null,
  longitude: null,
};

const theatre: PublicEvent = {
  id: "7a1f2b3c-4d5e-4f60-8a9b-1c2d3e4f5a6b",
  eventCode: "EVT-LETTER-02",
  name: "The Last Letter",
  venue: "Prithvi Theatre, Mumbai",
  category: "Theatre",
  startsAt: "2026-12-21T19:30:00.000+05:30",
  ticketPriceMinor: 45_000,
  capacity: 120,
  seatsAvailable: 0,
  description: null,
  coverImageUrl: null,
  galleryImageUrls: [],
  latitude: null,
  longitude: null,
};

function mockAnonymous() {
  vi.spyOn(api.auth, "me").mockRejectedValue(
    new ApiError(401, "UNAUTHENTICATED", "Authentication required."),
  );
}

function mockSession() {
  vi.spyOn(api.auth, "me").mockResolvedValue({ user: baseUser });
}

function renderHome() {
  render(
    <MemoryRouter>
      <AuthProvider>
        <HomePage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("public homepage", () => {
  it("keeps anonymous visitors on the editorial shell without fetching events", async () => {
    mockAnonymous();
    const list = vi
      .spyOn(api.events, "list")
      .mockResolvedValue({ events: [concert] });

    renderHome();

    expect(
      await screen.findByRole("link", { name: "Sign in to see what is on" }),
    ).toHaveAttribute("href", "/login");
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Find your next night out.",
      }),
    ).toBeInTheDocument();

    expect(list).not.toHaveBeenCalled();
    expect(screen.queryByText(concert.name)).not.toBeInTheDocument();
    expect(screen.queryByText(theatre.name)).not.toBeInTheDocument();
  });

  it("toggles the category strip pause state", async () => {
    mockAnonymous();
    vi.spyOn(api.events, "list").mockResolvedValue({ events: [] });

    renderHome();

    const pause = await screen.findByRole("button", {
      name: "Pause categories",
    });
    expect(pause).toHaveAttribute("aria-pressed", "false");

    const user = userEvent.setup();
    await user.click(pause);

    expect(
      screen.getByRole("button", { name: "Play categories" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("renders real event names, venues, prices, sold-out state and links", async () => {
    mockSession();
    vi.spyOn(api.events, "list").mockResolvedValue({
      events: [concert, theatre],
    });

    renderHome();

    expect(await screen.findAllByText(concert.name)).not.toHaveLength(0);
    expect(screen.getAllByText(theatre.name)).not.toHaveLength(0);

    expect(screen.getAllByText(concert.venue)).not.toHaveLength(0);
    expect(screen.getAllByText(theatre.venue)).not.toHaveLength(0);

    expect(
      screen.getAllByText(formatPrice(concert.ticketPriceMinor)),
    ).not.toHaveLength(0);
    expect(
      screen.getAllByText(formatPrice(theatre.ticketPriceMinor)),
    ).not.toHaveLength(0);

    expect(screen.getAllByText("Sold out")).not.toHaveLength(0);
    expect(screen.getByText("No seats left")).toBeInTheDocument();

    const concertLinks = screen.getAllByRole("link", {
      name: `View ${concert.name}`,
    });
    expect(
      concertLinks.some(
        (link) => link.getAttribute("href") === `/events/${concert.id}`,
      ),
    ).toBe(true);

    const theatreLinks = screen.getAllByRole("link", {
      name: `View ${theatre.name}`,
    });
    expect(
      theatreLinks.some(
        (link) => link.getAttribute("href") === `/events/${theatre.id}`,
      ),
    ).toBe(true);
  });

  it("uses plain cards instead of the five-slot mosaic for a short catalogue", async () => {
    mockSession();
    vi.spyOn(api.events, "list").mockResolvedValue({
      events: [concert, theatre],
    });

    renderHome();

    expect(await screen.findAllByText(concert.name)).not.toHaveLength(0);
    expect(screen.queryByText("Full catalogue")).not.toBeInTheDocument();
  });

  it("shows the empty state when the catalogue resolves with no events", async () => {
    mockSession();
    vi.spyOn(api.events, "list").mockResolvedValue({ events: [] });

    renderHome();

    expect(
      await screen.findByText("No upcoming events yet"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Explore events" }),
    ).toHaveAttribute("href", "/events");
  });

  it("shows an error state and retries the request", async () => {
    mockSession();
    const list = vi
      .spyOn(api.events, "list")
      .mockRejectedValue(
        new ApiError(500, "SERVER_ERROR", "The server failed."),
      );

    renderHome();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not load events right now.",
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  });
});
