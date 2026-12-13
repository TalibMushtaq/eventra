import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UserEvent } from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicBookingHistory } from "@app/contracts";
import { ApiError, api } from "../../../lib/api";
import { formatEventDate } from "../../events/event-format";
import { CancelBookingButton } from "../components/cancel-booking";

// Real-shaped history fixture: the dialog renders only what the API returns.
const baseBooking: PublicBookingHistory = {
  id: "1c9d3f6a-2b4e-4f70-9a8b-7c6d5e4f3a2b",
  eventId: "6f0e0e5e-7c55-4a0e-9b2d-0f1b2c3d4e5f",
  tickets: 2,
  unitPriceMinor: 125_000,
  totalPriceMinor: "250000",
  status: "CONFIRMED",
  bookedAt: "2026-12-13T10:00:00.000Z",
  event: {
    eventCode: "EVT-NOIR-01",
    name: "Midnight Noir",
    venue: "The Blue Room, Mumbai",
    category: "Concert",
    startsAt: "2026-12-19T20:00:00.000+05:30",
  },
};

const cancelledBooking: PublicBookingHistory = {
  ...baseBooking,
  status: "CANCELLED",
};

function renderButton(
  overrides?: Partial<PublicBookingHistory>,
): { onCancelled: ReturnType<typeof vi.fn>; trigger: HTMLElement } {
  const onCancelled = vi.fn();

  render(
    <MemoryRouter>
      <CancelBookingButton
        booking={{ ...baseBooking, ...overrides }}
        onCancelled={onCancelled}
      />
    </MemoryRouter>,
  );

  return {
    onCancelled,
    trigger: screen.getByRole("button", {
      name: /^Cancel (booking|ticket)$/,
    }),
  };
}

async function openDialog(user: UserEvent): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: /^Cancel (booking|ticket)$/ }));

  return screen.getByRole("dialog");
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("cancel booking dialog", () => {
  it("opens a labelled dialog naming the event, date and every ticket", async () => {
    renderButton();
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: "Cancel booking" });

    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");

    await user.click(trigger);

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Cancel this booking?" }),
    ).toBeInTheDocument();
    expect(dialog).toHaveTextContent(baseBooking.event.name);
    expect(dialog).toHaveTextContent(
      formatEventDate(baseBooking.event.startsAt),
    );
    expect(dialog).toHaveTextContent(
      "All 2 tickets for this booking will be cancelled and released back to the event. This cannot be undone.",
    );
    expect(
      within(dialog).getByRole("button", { name: "Keep booking" }),
    ).toHaveFocus();
  });

  it("labels the trigger for a single ticket", () => {
    renderButton({ tickets: 1 });

    expect(
      screen.getByRole("button", { name: "Cancel ticket" }),
    ).toBeInTheDocument();
  });

  it("closes from Keep booking without cancelling and restores focus", async () => {
    const cancelSpy = vi.spyOn(api.bookings, "cancel");
    const { trigger } = renderButton();
    const user = userEvent.setup();

    await user.click(trigger);
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Keep booking",
      }),
    );

    expect(
      screen.queryByRole("heading", { name: "Cancel this booking?" }),
    ).not.toBeInTheDocument();
    expect(cancelSpy).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();
  });

  it("closes on Escape without cancelling", async () => {
    const cancelSpy = vi.spyOn(api.bookings, "cancel");
    renderButton();
    const user = userEvent.setup();

    await openDialog(user);
    await user.keyboard("{Escape}");

    expect(
      screen.queryByRole("heading", { name: "Cancel this booking?" }),
    ).not.toBeInTheDocument();
    expect(cancelSpy).not.toHaveBeenCalled();
  });

  it("keeps keyboard focus inside the confirmation", async () => {
    renderButton();
    const user = userEvent.setup();
    const dialog = await openDialog(user);
    const keep = within(dialog).getByRole("button", { name: "Keep booking" });
    const confirm = within(dialog).getByRole("button", {
      name: "Cancel booking",
    });

    expect(keep).toHaveFocus();
    await user.tab();
    expect(confirm).toHaveFocus();
    await user.tab();
    expect(keep).toHaveFocus();
    await user.tab({ shift: true });
    expect(confirm).toHaveFocus();
  });

  it("cancels once, closes, then asks the page to refresh", async () => {
    const cancelSpy = vi
      .spyOn(api.bookings, "cancel")
      .mockResolvedValue({ booking: cancelledBooking });
    const { onCancelled, trigger } = renderButton();
    const user = userEvent.setup();

    const dialog = await openDialog(user);
    expect(onCancelled).not.toHaveBeenCalled();

    await user.click(
      within(dialog).getByRole("button", { name: "Cancel booking" }),
    );

    await waitFor(() => expect(onCancelled).toHaveBeenCalledTimes(1));

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(cancelSpy).toHaveBeenCalledWith(baseBooking.id);
    expect(
      screen.queryByRole("heading", { name: "Cancel this booking?" }),
    ).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("blocks duplicate submissions while the request is pending", async () => {
    let resolveCancel!: (value: {
      booking: PublicBookingHistory;
    }) => void;
    const pendingCancel = new Promise<{ booking: PublicBookingHistory }>(
      (resolve) => {
        resolveCancel = resolve;
      },
    );
    const cancelSpy = vi
      .spyOn(api.bookings, "cancel")
      .mockReturnValue(pendingCancel);
    const { onCancelled } = renderButton();
    const user = userEvent.setup();

    const dialog = await openDialog(user);
    const confirmButton = within(dialog).getByRole("button", {
      name: "Cancel booking",
    });

    // Both clicks happen before React can repaint the disabled state, so only
    // the in-flight ref can stop the second submission.
    await act(async () => {
      fireEvent.click(confirmButton);
      fireEvent.click(confirmButton);
    });

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(
      within(dialog).getByRole("button", { name: "Cancelling…" }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole("button", { name: "Keep booking" }),
    ).toBeDisabled();
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(onCancelled).not.toHaveBeenCalled();

    await act(async () => {
      resolveCancel({ booking: cancelledBooking });
    });

    await waitFor(() => expect(onCancelled).toHaveBeenCalledTimes(1));
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole("heading", { name: "Cancel this booking?" }),
    ).not.toBeInTheDocument();
  });

  it("explains an already-cancelled booking and refreshes history", async () => {
    vi.spyOn(api.bookings, "cancel").mockRejectedValue(
      new ApiError(409, "BOOKING_ALREADY_CANCELLED", "already cancelled"),
    );
    const { onCancelled } = renderButton();
    const user = userEvent.setup();

    const dialog = await openDialog(user);
    await user.click(
      within(dialog).getByRole("button", { name: "Cancel booking" }),
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "This booking has already been cancelled.",
      ),
    );
    expect(onCancelled).not.toHaveBeenCalled();
    expect(
      within(dialog).getByRole("button", { name: "Cancel booking" }),
    ).toBeDisabled();

    // The refresh is deferred so the dialog is not unmounted mid-message.
    await user.click(
      within(dialog).getByRole("button", { name: "Keep booking" }),
    );
    await waitFor(() => expect(onCancelled).toHaveBeenCalledTimes(1));
  });

  it("explains a started event and refreshes history", async () => {
    vi.spyOn(api.bookings, "cancel").mockRejectedValue(
      new ApiError(409, "EVENT_ALREADY_STARTED", "event started"),
    );
    const { onCancelled } = renderButton();
    const user = userEvent.setup();

    const dialog = await openDialog(user);
    await user.click(
      within(dialog).getByRole("button", { name: "Cancel booking" }),
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "This event has already started, so this booking can no longer be cancelled.",
      ),
    );
    expect(onCancelled).not.toHaveBeenCalled();
    expect(
      within(dialog).getByRole("button", { name: "Cancel booking" }),
    ).toBeDisabled();

    await user.click(
      within(dialog).getByRole("button", { name: "Keep booking" }),
    );
    await waitFor(() => expect(onCancelled).toHaveBeenCalledTimes(1));
  });

  it("explains an access restriction without refreshing", async () => {
    vi.spyOn(api.bookings, "cancel").mockRejectedValue(
      new ApiError(403, "FORBIDDEN", "forbidden"),
    );
    const { onCancelled } = renderButton();
    const user = userEvent.setup();

    const dialog = await openDialog(user);
    await user.click(
      within(dialog).getByRole("button", { name: "Cancel booking" }),
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "You do not have access to this booking.",
      ),
    );
    expect(onCancelled).not.toHaveBeenCalled();
  });

  it("explains a missing booking and refreshes history", async () => {
    vi.spyOn(api.bookings, "cancel").mockRejectedValue(
      new ApiError(404, "NOT_FOUND", "not found"),
    );
    const { onCancelled } = renderButton();
    const user = userEvent.setup();

    const dialog = await openDialog(user);
    await user.click(
      within(dialog).getByRole("button", { name: "Cancel booking" }),
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "This booking is no longer available.",
      ),
    );
    expect(onCancelled).not.toHaveBeenCalled();

    await user.click(
      within(dialog).getByRole("button", { name: "Keep booking" }),
    );
    await waitFor(() => expect(onCancelled).toHaveBeenCalledTimes(1));
  });

  it("sends an expired session to a full-page sign in", async () => {
    vi.spyOn(api.bookings, "cancel").mockRejectedValue(
      new ApiError(401, "UNAUTHENTICATED", "unauthenticated"),
    );
    renderButton();
    const user = userEvent.setup();

    const dialog = await openDialog(user);
    await user.click(
      within(dialog).getByRole("button", { name: "Cancel booking" }),
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Your session has ended. Sign in again to manage this booking.",
      ),
    );

    const link = within(dialog).getByRole("link", { name: "Sign in" });
    expect(link).toHaveAttribute("href", "/login");
    // reloadDocument: a client-side link would bounce off the stale provider.
    expect(link).not.toHaveAttribute("data-discover");
  });

  it("retries a network failure", async () => {
    const cancelSpy = vi
      .spyOn(api.bookings, "cancel")
      .mockRejectedValue(new ApiError(0, "NETWORK_ERROR", "offline"));
    renderButton();
    const user = userEvent.setup();

    const dialog = await openDialog(user);
    await user.click(
      within(dialog).getByRole("button", { name: "Cancel booking" }),
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Cannot reach the server. Check your connection and try again.",
      ),
    );

    await user.click(
      within(dialog).getByRole("button", { name: "Try again" }),
    );

    await waitFor(() => expect(cancelSpy).toHaveBeenCalledTimes(2));
    expect(cancelSpy).toHaveBeenCalledWith(baseBooking.id);
  });
});
