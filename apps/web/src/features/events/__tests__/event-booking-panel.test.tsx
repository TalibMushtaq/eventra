import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicBooking, PublicEvent } from "@app/contracts";
import { ApiError, api } from "../../../lib/api";
import { EventBookingPanel } from "../components/event-booking-panel";
import { formatMinorUnits } from "../event-format";

// Real-shaped contract fixtures: the panel renders only what the API returns.
const baseEvent: PublicEvent = {
  id: "6f0e0e5e-7c55-4a0e-9b2d-0f1b2c3d4e5f",
  eventCode: "EVT-JAZZ-01",
  name: "Jazz Night",
  venue: "The Blue Room, Mumbai",
  category: "Concert",
  startsAt: "2026-12-19T20:00:00.000+05:30",
  ticketPriceMinor: 125_050,
  capacity: 120,
  seatsAvailable: 10,
  description: null,
  coverImageUrl: null,
  galleryImageUrls: [],
  latitude: null,
  longitude: null,
};

const confirmedBooking: PublicBooking = {
  id: "1c9d3f6a-2b4e-4f70-9a8b-7c6d5e4f3a2b",
  eventId: baseEvent.id,
  tickets: 2,
  unitPriceMinor: 125_050,
  totalPriceMinor: "250100",
  status: "CONFIRMED",
  bookedAt: "2026-12-13T10:00:00.000Z",
};

function renderPanel(overrides?: {
  event?: PublicEvent;
  started?: boolean;
  onRefresh?: () => Promise<PublicEvent | null>;
}) {
  const onRefresh =
    overrides?.onRefresh ?? vi.fn().mockResolvedValue(null);

  render(
    <MemoryRouter>
      <EventBookingPanel
        event={overrides?.event ?? baseEvent}
        started={overrides?.started ?? false}
        onRefresh={onRefresh}
      />
    </MemoryRouter>,
  );

  return { onRefresh };
}

async function setQuantity(value: string): Promise<void> {
  const user = userEvent.setup();
  const input = screen.getByLabelText("Ticket quantity");
  await user.clear(input);
  if (value !== "") {
    await user.type(input, value);
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("event booking panel", () => {
  it("shows the exact BigInt total for the chosen quantity", async () => {
    renderPanel();

    await setQuantity("3");

    expect(screen.getByText("Total")).toBeInTheDocument();
    expect(screen.getByText("₹3,751.50")).toBeInTheDocument();
    expect(
      screen.getByText(formatMinorUnits("375150")),
    ).toBeInTheDocument();
  });

  it.each(["0", "11", ""])(
    "rejects an invalid quantity (%j) without calling the API",
    async (value) => {
      const book = vi.spyOn(api.events, "book");

      renderPanel();
      await setQuantity(value);

      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.getByLabelText("Ticket quantity")).toHaveAttribute(
        "aria-invalid",
        "true",
      );

      const submit = screen.getByRole("button", { name: /Book tickets/ });
      expect(submit).toBeDisabled();
      await userEvent.setup().click(submit);

      expect(book).not.toHaveBeenCalled();
      expect(screen.getByText("—")).toBeInTheDocument();
    },
  );

  it("shows the server-confirmed booking and refreshes availability", async () => {
    const book = vi
      .spyOn(api.events, "book")
      .mockResolvedValue({ booking: confirmedBooking });
    const onRefresh = vi.fn().mockResolvedValue({
      ...baseEvent,
      seatsAvailable: 8,
    });

    renderPanel({ onRefresh });
    await setQuantity("2");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Book tickets/ }));

    const status = await screen.findByRole("status");

    expect(status).toHaveTextContent("Booking confirmed");
    expect(status).toHaveTextContent(confirmedBooking.id);
    expect(screen.getByText("Tickets").closest("div")).toHaveTextContent("2");
    // The receipt uses the server string, not a client recomputation.
    expect(status).toHaveTextContent("₹2,501");
    expect(status).toHaveTextContent("₹1,250.50");

    expect(book).toHaveBeenCalledWith(baseEvent.id, { tickets: 2 });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("link", { name: "View my bookings" }),
    ).toHaveAttribute("href", "/bookings");
    expect(
      screen.getByRole("button", { name: "Book more tickets" }),
    ).toBeInTheDocument();
  });

  it("submits only once when the button is clicked twice", async () => {
    let resolveBooking!: (value: { booking: PublicBooking }) => void;
    const pendingBooking = new Promise<{ booking: PublicBooking }>(
      (resolve) => {
        resolveBooking = resolve;
      },
    );
    const book = vi
      .spyOn(api.events, "book")
      .mockReturnValue(pendingBooking);

    renderPanel();
    const submit = screen.getByRole("button", { name: /Book tickets/ });
    const user = userEvent.setup();

    await user.click(submit);
    await user.click(submit);

    expect(book).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveBooking({ booking: confirmedBooking });
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Booking confirmed",
    );
  });

  it("refreshes availability and clamps the quantity after a seat conflict", async () => {
    vi.spyOn(api.events, "book").mockRejectedValue(
      new ApiError(409, "INSUFFICIENT_SEATS", "Not enough seats."),
    );
    const onRefresh = vi.fn().mockResolvedValue({
      ...baseEvent,
      seatsAvailable: 1,
    });

    renderPanel({ event: { ...baseEvent, seatsAvailable: 5 }, onRefresh });
    await setQuantity("5");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Book tickets/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Those seats were taken while you were booking.",
    );
    expect(onRefresh).toHaveBeenCalledTimes(1);

    await waitFor(() =>
      expect(screen.getByLabelText("Ticket quantity")).toHaveValue(1),
    );
  });

  it("closes the form when the server reports the event already started", async () => {
    vi.spyOn(api.events, "book").mockRejectedValue(
      new ApiError(
        409,
        "EVENT_ALREADY_STARTED",
        "This event has already started.",
      ),
    );
    const onRefresh = vi.fn().mockResolvedValue(null);

    renderPanel({ onRefresh });
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Book tickets/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This event has already started, so tickets are no longer on sale.",
    );
    expect(
      screen.getByRole("button", { name: "Booking closed" }),
    ).toBeDisabled();
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it("offers a sign-in link when the session has ended", async () => {
    vi.spyOn(api.events, "book").mockRejectedValue(
      new ApiError(401, "UNAUTHENTICATED", "Authentication required."),
    );

    renderPanel();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Book tickets/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your session has ended. Sign in again to finish this booking.",
    );
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it.each([
    [
      "a dropped response",
      new ApiError(0, "NETWORK_ERROR", "Unable to reach the server."),
    ],
    [
      "an unreadable success response",
      new ApiError(201, "INVALID_RESPONSE", "Received an invalid response."),
    ],
  ])(
    "treats %s as an unknown outcome and blocks a resubmission",
    async (_label, error) => {
      const book = vi.spyOn(api.events, "book").mockRejectedValue(error);

      renderPanel();
      await setQuantity("2");
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: /Book tickets/ }));

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent("this booking may have gone through");
      expect(
        screen.getByRole("link", { name: "Check My Bookings" }),
      ).toHaveAttribute("href", "/bookings");
      // An explicit retry would create a second booking, so it must be absent.
      expect(
        screen.queryByRole("button", { name: "Try again" }),
      ).not.toBeInTheDocument();

      const submit = screen.getByRole("button", {
        name: "Booking status unknown",
      });
      expect(submit).toBeDisabled();
      expect(screen.getByLabelText("Ticket quantity")).toBeDisabled();

      await user.click(submit);
      expect(book).toHaveBeenCalledTimes(1);
    },
  );

  it("still offers a retry for a definite server failure", async () => {
    const book = vi
      .spyOn(api.events, "book")
      .mockRejectedValueOnce(
        new ApiError(500, "INTERNAL_ERROR", "Request failed."),
      )
      .mockResolvedValueOnce({ booking: confirmedBooking });

    renderPanel();
    await setQuantity("2");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Book tickets/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not complete this booking.",
    );

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Booking confirmed",
    );
    expect(book).toHaveBeenLastCalledWith(baseEvent.id, { tickets: 2 });
  });

  it("shows the server validation message unchanged", async () => {
    vi.spyOn(api.events, "book").mockRejectedValue(
      new ApiError(
        400,
        "VALIDATION_ERROR",
        "tickets must be a positive integer.",
      ),
    );

    renderPanel();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Book tickets/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "tickets must be a positive integer.",
    );
  });

  it("disables the action when sold out", async () => {
    const book = vi.spyOn(api.events, "book");

    renderPanel({ event: { ...baseEvent, seatsAvailable: 0 } });

    const submit = screen.getByRole("button", { name: "Sold out" });
    expect(submit).toBeDisabled();
    expect(screen.getByLabelText("Ticket quantity")).toBeDisabled();

    await userEvent.setup().click(submit);
    expect(book).not.toHaveBeenCalled();
  });

  it("disables the action when the event has started", async () => {
    const book = vi.spyOn(api.events, "book");

    renderPanel({ started: true });

    expect(screen.getByText("This event has started")).toBeInTheDocument();
    const submit = screen.getByRole("button", { name: "Booking closed" });
    expect(submit).toBeDisabled();

    await userEvent.setup().click(submit);
    expect(book).not.toHaveBeenCalled();
  });

  it("reuses the refreshed availability after booking more tickets", async () => {
    vi.spyOn(api.events, "book").mockResolvedValue({
      booking: confirmedBooking,
    });
    const onRefresh = vi.fn().mockResolvedValue({
      ...baseEvent,
      seatsAvailable: 8,
    });

    renderPanel({ onRefresh });
    await setQuantity("2");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Book tickets/ }));
    await screen.findByRole("status");

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Book more tickets" }));

    expect(screen.getByLabelText("Ticket quantity")).toHaveValue(1);
    expect(screen.getByText("8 seats available")).toBeInTheDocument();
    // Confirmation is replaced by the fresh form, not kept alongside it.
    expect(screen.queryByText("Booking confirmed")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Book tickets/ }),
    ).toBeInTheDocument();
  });
});
