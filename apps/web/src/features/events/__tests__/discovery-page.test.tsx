import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicEvent } from "@app/contracts";
import { ApiError, api } from "../../../lib/api";
import { DiscoveryPage } from "../pages/discovery-page";

// Contract-shaped fixture: the page only ever renders what the API returns.
const jazzNight: PublicEvent = {
  id: "6f0e0e5e-7c55-4a0e-9b2d-0f1b2c3d4e5f",
  eventCode: "EVT-JAZZ-01",
  name: "Jazz Night",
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

function localMidnight(year: number, month: number, day: number): string {
  const instant = new Date(2000, 0, 1);
  instant.setFullYear(year, month - 1, day);
  instant.setHours(0, 0, 0, 0);

  return instant.toISOString();
}

/**
 * Exposes the current query string and history controls so the test can prove
 * that Apply pushes a real history entry rather than replacing one.
 */
function LocationProbe() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <div>
      <output data-testid="location-search">{location.search}</output>
      <button type="button" onClick={() => navigate(-1)}>
        Go back
      </button>
    </div>
  );
}

function renderPage(initialEntry: string) {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/events" element={<DiscoveryPage />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("discovery page", () => {
  it("initializes the form from the URL and searches with the built query", async () => {
    const search = vi
      .spyOn(api.events, "search")
      .mockResolvedValue({ events: [jazzNight] });

    renderPage(
      "/events?name=jazz&category=Concert&from=2026-07-10&to=2026-07-12&minPriceMinor=150000",
    );

    expect(screen.getByLabelText("Name")).toHaveValue("jazz");
    expect(screen.getByLabelText("Category")).toHaveValue("Concert");
    expect(screen.getByLabelText("From date")).toHaveValue("2026-07-10");
    expect(screen.getByLabelText("To date")).toHaveValue("2026-07-12");
    expect(screen.getByLabelText("Min price (₹)")).toHaveValue(1500);

    await waitFor(() =>
      expect(search).toHaveBeenCalledWith({
        name: "jazz",
        category: "Concert",
        from: localMidnight(2026, 7, 10),
        // The inclusive URL end date becomes an exclusive API bound.
        to: localMidnight(2026, 7, 13),
        minPriceMinor: 150_000,
      }),
    );

    expect(
      await screen.findByRole("heading", { name: "Jazz Night" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1 event found")).toBeInTheDocument();
  });

  it("applies the draft to the URL, pushes history and keeps Back working", async () => {
    const search = vi.spyOn(api.events, "search").mockResolvedValue({
      events: [jazzNight],
    });

    renderPage("/events");
    await waitFor(() => expect(search).toHaveBeenCalledWith({}));

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Name"), "Jazz");
    await user.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(search).toHaveBeenLastCalledWith({ name: "Jazz" }),
    );
    expect(screen.getByTestId("location-search")).toHaveTextContent(
      "name=Jazz",
    );

    await user.click(screen.getByRole("button", { name: "Go back" }));

    await waitFor(() => expect(search).toHaveBeenLastCalledWith({}));
    expect(screen.getByTestId("location-search")).toBeEmptyDOMElement();
    expect(screen.getByLabelText("Name")).toHaveValue("");
  });

  it("clears the URL and the form, then searches without filters", async () => {
    const search = vi
      .spyOn(api.events, "search")
      .mockResolvedValue({ events: [] });

    renderPage("/events?name=Jazz&category=Concert");
    await waitFor(() =>
      expect(search).toHaveBeenCalledWith({
        name: "Jazz",
        category: "Concert",
      }),
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Clear" }));

    await waitFor(() => expect(search).toHaveBeenLastCalledWith({}));
    expect(screen.getByTestId("location-search")).toBeEmptyDOMElement();
    expect(screen.getByLabelText("Name")).toHaveValue("");
    expect(screen.getByLabelText("Category")).toHaveValue("");
  });

  it("shows the empty state when the server returns no matches", async () => {
    vi.spyOn(api.events, "search").mockResolvedValue({ events: [] });

    renderPage("/events");

    expect(
      await screen.findByText("Nothing matched these filters."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Clear filters" }),
    ).toBeInTheDocument();
    expect(screen.getByText("0 events found")).toBeInTheDocument();
  });

  it("renders the sold-out badge from the API data", async () => {
    vi.spyOn(api.events, "search").mockResolvedValue({
      events: [{ ...jazzNight, seatsAvailable: 0 }],
    });

    renderPage("/events");

    expect(await screen.findByText("Sold out")).toBeInTheDocument();
  });

  it("shows an error state and retries the search", async () => {
    const search = vi
      .spyOn(api.events, "search")
      .mockRejectedValueOnce(
        new ApiError(500, "SERVER_ERROR", "The server failed."),
      )
      .mockResolvedValue({ events: [jazzNight] });

    renderPage("/events");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not load events right now.",
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(search).toHaveBeenCalledTimes(2));
    expect(
      await screen.findByRole("heading", { name: "Jazz Night" }),
    ).toBeInTheDocument();
  });

  it("reports an inverted price range instead of applying it", async () => {
    const search = vi.spyOn(api.events, "search").mockResolvedValue({
      events: [],
    });

    renderPage("/events");
    await waitFor(() => expect(search).toHaveBeenCalledWith({}));

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Min price (₹)"), "2000");
    await user.type(screen.getByLabelText("Max price (₹)"), "500");
    await user.click(screen.getByRole("button", { name: "Apply" }));

    expect(
      screen.getByText("Minimum price must be at most the maximum."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Max price (₹)")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(search).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("location-search")).toBeEmptyDOMElement();
  });
});
