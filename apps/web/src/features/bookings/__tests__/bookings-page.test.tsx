import {
  act,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicBookingHistory } from "@app/contracts";
import { ApiError, api } from "../../../lib/api";
import { formatEventDate, formatMinorUnits } from "../../events/event-format";
import { BookingsPage } from "../pages/bookings-page";

// The page only depends on the cancellation button's signature. Replacing the
// dialog keeps this suite about the page contract (refresh, notice, focus)
// without exercising the confirmation UI another agent owns.
vi.mock("../components/cancel-booking", () => ({
  CancelBookingButton: ({
    booking,
    onCancelled,
  }: {
    booking: PublicBookingHistory;
    onCancelled: () => void | Promise<void>;
  }) => (
    <button type="button" onClick={() => void onCancelled()}>
      Cancel {booking.tickets === 1 ? "ticket" : "booking"}
    </button>
  ),
}));

const upcoming: PublicBookingHistory = {
  id: "11111111-1111-4111-8111-111111111111",
  eventId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  tickets: 3,
  unitPriceMinor: 125_050,
  totalPriceMinor: "375150",
  status: "CONFIRMED",
  bookedAt: "2026-12-01T10:30:00.000+05:30",
  event: {
    eventCode: "EVT-NOIR-01",
    name: "Midnight Noir",
    venue: "The Blue Room, Mumbai",
    category: "Concert",
    startsAt: "2099-12-19T20:00:00.000+05:30",
  },
};

const past: PublicBookingHistory = {
  id: "22222222-2222-4222-8222-222222222222",
  eventId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  tickets: 1,
  unitPriceMinor: 50_000,
  totalPriceMinor: "50000",
  status: "CONFIRMED",
  bookedAt: "2000-01-01T09:00:00.000+05:30",
  event: {
    eventCode: "EVT-OLD-01",
    name: "Old Town Theatre",
    venue: "Rang Mandir, Pune",
    category: "Theatre",
    startsAt: "2000-01-15T19:00:00.000+05:30",
  },
};

const cancelledUpcoming: PublicBookingHistory = {
  id: "33333333-3333-4333-8333-333333333333",
  eventId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  tickets: 2,
  unitPriceMinor: 90_000,
  totalPriceMinor: "180000",
  status: "CANCELLED",
  bookedAt: "2026-11-20T08:15:00.000+05:30",
  event: {
    eventCode: "EVT-GALA-01",
    name: "Cancelled Gala",
    venue: "Grand Hall, Delhi",
    category: "Concert",
    startsAt: "2099-11-02T18:00:00.000+05:30",
  },
};

const cancelledPast: PublicBookingHistory = {
  id: "44444444-4444-4444-8444-444444444444",
  eventId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  tickets: 2,
  unitPriceMinor: 90_000,
  totalPriceMinor: "180000",
  status: "CANCELLED",
  bookedAt: "2001-01-02T11:00:00.000+05:30",
  event: {
    eventCode: "EVT-REVUE-01",
    name: "Cancelled Revue",
    venue: "Old Opera, Kolkata",
    category: "Theatre",
    startsAt: "2001-02-03T19:30:00.000+05:30",
  },
};

const ALL_FIXTURES = [
  upcoming,
  past,
  cancelledUpcoming,
  cancelledPast,
];

function cardFor(name: string): HTMLElement {
  const heading = screen.getByRole("heading", { level: 2, name });
  const card = heading.closest("article");

  if (!card) {
    throw new Error(`No booking card around the heading "${name}".`);
  }

  return card;
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/bookings"]}>
      <Routes>
        <Route path="/bookings" element={<BookingsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("bookings page", () => {
  it("renders the event summary, booking reference and stored prices", async () => {
    vi.spyOn(api.bookings, "mine").mockResolvedValue({ bookings: [upcoming] });

    renderPage();

    expect(
      await screen.findByRole("heading", { level: 2, name: "Midnight Noir" }),
    ).toBeInTheDocument();

    expect(screen.getByText("The Blue Room, Mumbai")).toBeInTheDocument();
    expect(
      screen.getByText(formatEventDate(upcoming.event.startsAt)),
    ).toBeInTheDocument();
    expect(screen.getByText(upcoming.id)).toBeInTheDocument();
    expect(
      screen.getByText(formatEventDate(upcoming.bookedAt)),
    ).toBeInTheDocument();
    expect(screen.getByText("3 × ₹1,250.50")).toBeInTheDocument();
    expect(
      screen.getByText(formatMinorUnits(upcoming.totalPriceMinor)),
    ).toBeInTheDocument();
    expect(screen.getByText("EVT-NOIR-01")).toBeInTheDocument();
    expect(screen.getByText("Confirmed")).toBeInTheDocument();
    // The event name is not a link: archived events would dead-end.
    expect(
      screen.queryByRole("link", { name: "Midnight Noir" }),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Cancel booking" }),
    ).toBeInTheDocument();
  });

  it("shows no cancellation action for cancelled or started bookings", async () => {
    vi.spyOn(api.bookings, "mine").mockResolvedValue({
      bookings: [cancelledUpcoming, past],
    });

    renderPage();

    expect(
      await screen.findByRole("heading", { level: 2, name: "Cancelled Gala" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Old Town Theatre" }),
    ).toBeInTheDocument();
    expect(
      within(cardFor("Cancelled Gala")).getByText("Cancelled"),
    ).toBeInTheDocument();
    expect(
      within(cardFor("Cancelled Gala")).queryByRole("button", {
        name: /^Cancel (booking|ticket)$/,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(cardFor("Old Town Theatre")).queryByRole("button", {
        name: /^Cancel (booking|ticket)$/,
      }),
    ).not.toBeInTheDocument();
  });

  it("filters by upcoming, past and cancelled and reflects aria-pressed", async () => {
    vi.spyOn(api.bookings, "mine").mockResolvedValue({
      bookings: ALL_FIXTURES,
    });
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", { level: 2, name: "Midnight Noir" });
    expect(screen.getByText("4 bookings")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "All" }),
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Upcoming" }));

    expect(screen.getByText("1 booking")).toBeInTheDocument();
    expect(screen.getByText("Midnight Noir")).toBeInTheDocument();
    expect(screen.queryByText("Old Town Theatre")).not.toBeInTheDocument();
    expect(screen.queryByText("Cancelled Gala")).not.toBeInTheDocument();
    expect(screen.queryByText("Cancelled Revue")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Upcoming" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "All" }),
    ).toHaveAttribute("aria-pressed", "false");

    await user.click(screen.getByRole("button", { name: "Past" }));

    expect(screen.getByText("2 bookings")).toBeInTheDocument();
    expect(screen.getByText("Old Town Theatre")).toBeInTheDocument();
    expect(screen.getByText("Cancelled Revue")).toBeInTheDocument();
    expect(screen.queryByText("Midnight Noir")).not.toBeInTheDocument();
    expect(screen.queryByText("Cancelled Gala")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancelled" }));

    expect(screen.getByText("2 bookings")).toBeInTheDocument();
    expect(screen.getByText("Cancelled Gala")).toBeInTheDocument();
    expect(screen.getByText("Cancelled Revue")).toBeInTheDocument();
    expect(screen.queryByText("Midnight Noir")).not.toBeInTheDocument();
    expect(screen.queryByText("Old Town Theatre")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cancelled" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("explains an empty filter and restores every booking", async () => {
    vi.spyOn(api.bookings, "mine").mockResolvedValue({
      bookings: [upcoming, past],
    });
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", { level: 2, name: "Midnight Noir" });
    await user.click(screen.getByRole("button", { name: "Cancelled" }));

    expect(screen.getByText("No cancelled bookings")).toBeInTheDocument();
    expect(screen.getByText("0 bookings")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Show all bookings" }),
    );

    expect(screen.getByText("2 bookings")).toBeInTheDocument();
    expect(screen.getByText("Midnight Noir")).toBeInTheDocument();
    expect(screen.getByText("Old Town Theatre")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "All" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("shows the empty history with a link to the catalogue", async () => {
    vi.spyOn(api.bookings, "mine").mockResolvedValue({ bookings: [] });

    renderPage();

    expect(await screen.findByText("No bookings yet")).toBeInTheDocument();

    const find = screen.getByRole("link", { name: "Find an event" });
    expect(find).toHaveAttribute("href", "/events");
    expect(
      screen.queryByRole("group", { name: "Booking filters" }),
    ).not.toBeInTheDocument();
  });

  it("shows the loading panel before the history resolves", async () => {
    let resolve!: (value: {
      bookings: PublicBookingHistory[];
    }) => void;
    const pending = new Promise<{ bookings: PublicBookingHistory[] }>(
      (done) => {
        resolve = done;
      },
    );
    vi.spyOn(api.bookings, "mine").mockReturnValue(pending);

    renderPage();

    expect(screen.getByText("Loading your bookings")).toBeInTheDocument();

    await act(async () => {
      resolve({ bookings: [upcoming] });
    });

    expect(
      await screen.findByRole("heading", { level: 2, name: "Midnight Noir" }),
    ).toBeInTheDocument();
  });

  it("reports a server failure and retries", async () => {
    const mine = vi
      .spyOn(api.bookings, "mine")
      .mockRejectedValueOnce(
        new ApiError(500, "SERVER_ERROR", "The server failed."),
      )
      .mockResolvedValue({ bookings: [upcoming] });
    const user = userEvent.setup();

    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not load your bookings right now.",
    );

    await user.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(mine).toHaveBeenCalledTimes(2));
    expect(
      await screen.findByRole("heading", { level: 2, name: "Midnight Noir" }),
    ).toBeInTheDocument();
  });

  it("shows the sign-in state when the session has expired", async () => {
    vi.spyOn(api.bookings, "mine").mockRejectedValue(
      new ApiError(401, "UNAUTHENTICATED", "Session expired."),
    );

    renderPage();

    expect(
      await screen.findByText("Your session has ended."),
    ).toBeInTheDocument();
    // The kicker names the cause instead of the generic error label.
    expect(screen.getByText("Session ended")).toBeInTheDocument();

    const signIn = screen.getByRole("link", { name: "Sign in again" });
    expect(signIn).toHaveAttribute("href", "/login");
    expect(
      screen.queryByRole("button", { name: "Retry" }),
    ).not.toBeInTheDocument();
  });

  it("refreshes, announces and restores focus after a cancellation", async () => {
    const mine = vi
      .spyOn(api.bookings, "mine")
      .mockResolvedValue({ bookings: [upcoming] });
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", { level: 2, name: "Midnight Noir" });
    await user.click(screen.getByRole("button", { name: "Cancel booking" }));

    await waitFor(() => expect(mine).toHaveBeenCalledTimes(2));

    expect(
      await screen.findByText(
        "Booking cancelled. All tickets for that booking have been released.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Booking cancelled.",
    );

    const heading = screen.getByRole("heading", {
      level: 1,
      name: "My bookings",
    });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it("keeps a cancelled booking in All with its original prices", async () => {
    vi.spyOn(api.bookings, "mine").mockResolvedValue({
      bookings: [cancelledPast],
    });
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", { level: 2, name: "Cancelled Revue" });

    expect(screen.getByText("2 × ₹900")).toBeInTheDocument();
    expect(
      screen.getByText(formatMinorUnits(cancelledPast.totalPriceMinor)),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Cancel (booking|ticket)$/ }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancelled" }));
    await user.click(screen.getByRole("button", { name: "All" }));

    expect(screen.getByText("Cancelled Revue")).toBeInTheDocument();
    expect(screen.getByText("2 × ₹900")).toBeInTheDocument();
    expect(
      screen.getByText(formatMinorUnits(cancelledPast.totalPriceMinor)),
    ).toBeInTheDocument();
  });
});
