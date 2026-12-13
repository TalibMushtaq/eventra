import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicEvent } from "@app/contracts";
import { ApiError, api } from "../../../lib/api";
import { AdminPage } from "../pages/admin-page";

/*
 * The page owns orchestration, not the dialogs. Replacing the four action
 * modules with buttons that fire the documented callbacks proves the page's
 * contract (refresh, notice, focus) without duplicating the other agents'
 * mutation tests.
 */
vi.mock("../components/event-form", () => ({
  CreateEventButton: ({
    onSaved,
  }: {
    onSaved: (event: PublicEvent) => void;
  }) => (
    <button type="button" onClick={() => onSaved({} as PublicEvent)}>
      Create event
    </button>
  ),
  EditEventButton: ({
    event,
    onSaved,
  }: {
    event: PublicEvent;
    onSaved: (event: PublicEvent) => void;
  }) => (
    <button type="button" onClick={() => onSaved(event)}>
      Edit
    </button>
  ),
}));

vi.mock("../components/event-actions", () => ({
  AddSeatsButton: ({
    event,
    onUpdated,
  }: {
    event: PublicEvent;
    onUpdated: (event: PublicEvent) => void;
  }) => (
    <button type="button" onClick={() => onUpdated(event)}>
      Add seats
    </button>
  ),
  ArchiveEventButton: ({ onArchived }: { onArchived: () => void }) => (
    <button type="button" onClick={onArchived}>
      Archive
    </button>
  ),
}));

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

const galleryWalk: PublicEvent = {
  id: "8a1f1f1f-2b3c-4d5e-8f90-a1b2c3d4e5f6",
  eventCode: "ART-02",
  name: "Gallery Walk",
  venue: "Lake Gallery, Pune",
  category: "Art",
  startsAt: "2026-12-21T11:00:00.000+05:30",
  ticketPriceMinor: 50_000,
  capacity: 120,
  seatsAvailable: 0,
  description: null,
  coverImageUrl: null,
  galleryImageUrls: [],
  latitude: null,
  longitude: null,
};

const openingNight: PublicEvent = {
  id: "9b2f2f2f-3c4d-5e6f-9a0b-b1c2d3e4f5a6",
  eventCode: "THR-03",
  name: "Opening Night",
  venue: "Prithvi Theatre, Mumbai",
  category: "Theatre",
  startsAt: "2026-12-23T19:30:00.000+05:30",
  ticketPriceMinor: 90_000,
  capacity: 80,
  seatsAvailable: 10,
  description: null,
  coverImageUrl: null,
  galleryImageUrls: [],
  latitude: null,
  longitude: null,
};

const events = [jazzNight, galleryWalk, openingNight];

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/admin"]}>
      <AdminPage />
    </MemoryRouter>,
  );
}

function metricValue(label: string): string | null {
  const totals = screen.getByRole("region", {
    name: "Upcoming event totals",
  });

  return within(totals).getByText(label).previousElementSibling?.textContent ?? null;
}

async function waitForTable(): Promise<HTMLElement> {
  return screen.findByRole("table", { name: "Upcoming events" });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("admin page", () => {
  it("renders upcoming metrics, rows and status text from the server list", async () => {
    vi.spyOn(api.events, "list").mockResolvedValue({ events });
    renderPage();

    expect(
      screen.getByText(
        "This dashboard reads the upcoming discovery catalogue. Past and archived events are not available here.",
      ),
    ).toBeInTheDocument();

    const table = await waitForTable();

    await waitFor(() => expect(metricValue("Upcoming events")).toBe("3"));
    expect(metricValue("Available seats")).toBe("52");
    expect(metricValue("Sold out")).toBe("1");

    expect(
      screen.getByRole("heading", { level: 1, name: "Manage events" }).tagName,
    ).toBe("H1");

    for (const entry of events) {
      expect(within(table).getByText(entry.name)).toBeInTheDocument();
      expect(within(table).getByText(entry.eventCode)).toBeInTheDocument();
      expect(within(table).getByText(entry.venue)).toBeInTheDocument();
    }

    expect(within(table).getByText("₹1,250")).toBeInTheDocument();
    expect(within(table).getByText("₹500")).toBeInTheDocument();
    expect(within(table).getByText("₹900")).toBeInTheDocument();

    // Availability is the stored fraction plus a plain-language label.
    expect(within(table).getByText("42 / 240")).toBeInTheDocument();
    expect(within(table).getByText("0 / 120")).toBeInTheDocument();
    expect(within(table).getByText("10 / 80")).toBeInTheDocument();

    expect(within(table).getAllByText("On sale")).toHaveLength(2);
    expect(within(table).getAllByText("Sold out")).toHaveLength(1);

    expect(
      screen.getByRole("option", { name: "All categories" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Concert" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Art" })).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Theatre" }),
    ).toBeInTheDocument();
  });

  it("filters rows by the query across name, code and venue and updates the count", async () => {
    vi.spyOn(api.events, "list").mockResolvedValue({ events });
    const user = userEvent.setup();
    renderPage();
    await waitForTable();

    expect(screen.getByText("3 upcoming events")).toBeInTheDocument();

    const search = screen.getByLabelText("Search events");
    await user.type(search, "blue");

    await waitFor(() =>
      expect(screen.getByText("1 upcoming event")).toBeInTheDocument(),
    );
    const table = screen.getByRole("table", { name: "Upcoming events" });
    expect(within(table).getByText("Jazz Night")).toBeInTheDocument();
    expect(within(table).queryByText("Gallery Walk")).not.toBeInTheDocument();

    // The code is part of the same search box.
    await user.clear(search);
    await user.type(search, "thr-03");
    await waitFor(() =>
      expect(within(table).getByText("Opening Night")).toBeInTheDocument(),
    );
    expect(within(table).queryByText("Jazz Night")).not.toBeInTheDocument();
  });

  it("filters by category and combines it with the query", async () => {
    vi.spyOn(api.events, "list").mockResolvedValue({ events });
    const user = userEvent.setup();
    renderPage();
    await waitForTable();

    await user.selectOptions(screen.getByLabelText("Category"), "Art");

    await waitFor(() =>
      expect(screen.getByText("1 upcoming event")).toBeInTheDocument(),
    );
    let table = screen.getByRole("table", { name: "Upcoming events" });
    expect(within(table).getByText("Gallery Walk")).toBeInTheDocument();
    expect(within(table).queryByText("Jazz Night")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Search events"), "mumbai");
    expect(
      await screen.findByText("No events match these filters"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    table = await waitForTable();
    expect(screen.getByText("3 upcoming events")).toBeInTheDocument();
    expect(screen.getByLabelText("Search events")).toHaveValue("");
    expect(screen.getByLabelText("Category")).toHaveValue("");
    expect(within(table).getByText("Jazz Night")).toBeInTheDocument();
  });

  it("shows an explicit empty state when the catalogue has no upcoming events", async () => {
    vi.spyOn(api.events, "list").mockResolvedValue({ events: [] });
    renderPage();

    expect(await screen.findByText("No upcoming events")).toBeInTheDocument();
    expect(metricValue("Upcoming events")).toBe("0");
    expect(metricValue("Available seats")).toBe("0");
    expect(metricValue("Sold out")).toBe("0");
    expect(
      screen.getByRole("button", { name: "Create event" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("announces loading while the catalogue request is pending", () => {
    vi.spyOn(api.events, "list").mockReturnValue(
      new Promise(() => {
        /* A pending request is exactly what the loading state represents. */
      }),
    );
    renderPage();

    expect(
      screen.getByText("Loading the event catalogue"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows an error state and retries the list", async () => {
    const list = vi
      .spyOn(api.events, "list")
      .mockRejectedValueOnce(
        new ApiError(500, "INTERNAL_ERROR", "Something broke."),
      )
      .mockResolvedValue({ events });
    const user = userEvent.setup();
    renderPage();

    expect(
      await screen.findByText("We could not load the event catalogue."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await waitForTable()).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(2);
  });

  it("treats a 401 as an ended session with a document sign-in link", async () => {
    vi.spyOn(api.events, "list").mockRejectedValue(
      new ApiError(401, "UNAUTHENTICATED", "Sign in."),
    );
    renderPage();

    expect(await screen.findByText("Your session has ended.")).toBeInTheDocument();
    const signIn = screen.getByRole("link", { name: "Sign in again" });
    expect(signIn).toHaveAttribute("href", "/login");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("explains a 403 without pretending the catalogue is empty", async () => {
    vi.spyOn(api.events, "list").mockRejectedValue(
      new ApiError(403, "FORBIDDEN", "Admins only."),
    );
    renderPage();

    expect(await screen.findByText("Admin access required")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore home" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.queryByText("No upcoming events")).not.toBeInTheDocument();
  });

  it("refreshes, notices and refocuses the heading after every mutation callback", async () => {
    const list = vi.spyOn(api.events, "list").mockResolvedValue({ events });
    const user = userEvent.setup();
    renderPage();
    await waitForTable();

    expect(list).toHaveBeenCalledTimes(1);

    const heading = screen.getByRole("heading", {
      level: 1,
      name: "Manage events",
    });

    await user.click(screen.getByRole("button", { name: "Create event" }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Event saved."),
    );
    expect(list).toHaveBeenCalledTimes(2);
    expect(heading).toHaveFocus();

    await user.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Event saved."),
    );
    expect(list).toHaveBeenCalledTimes(3);
    expect(heading).toHaveFocus();

    await user.click(screen.getAllByRole("button", { name: "Add seats" })[0]);
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Seats added."),
    );
    expect(list).toHaveBeenCalledTimes(4);
    expect(heading).toHaveFocus();

    await user.click(screen.getAllByRole("button", { name: "Archive" })[0]);
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Event archived."),
    );
    expect(list).toHaveBeenCalledTimes(5);
    expect(heading).toHaveFocus();
  });

  it("keeps the mutation notice when the refresh fails", async () => {
    vi.spyOn(api.events, "list")
      .mockResolvedValueOnce({ events })
      .mockRejectedValueOnce(
        new ApiError(500, "INTERNAL_ERROR", "Something broke."),
      );
    const user = userEvent.setup();
    renderPage();
    await waitForTable();

    await user.click(screen.getByRole("button", { name: "Create event" }));

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Event saved."),
    );
    expect(screen.getByRole("table")).toBeInTheDocument();
  });
});
