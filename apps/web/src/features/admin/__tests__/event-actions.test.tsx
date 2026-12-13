import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UserEvent } from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POSTGRES_INTEGER_MAX } from "@app/contracts";
import type { PublicEvent } from "@app/contracts";
import { ApiError, api } from "../../../lib/api";
import { formatEventDate } from "../../events/event-format";
import { AddSeatsButton, ArchiveEventButton } from "../components/event-actions";

// Real-shaped event fixture: both dialogs render only what the API returns.
const baseEvent: PublicEvent = {
  id: "6f0e0e5e-7c55-4a0e-9b2d-0f1b2c3d4e5f",
  eventCode: "EVT-NOIR-01",
  name: "Midnight Noir",
  venue: "The Blue Room, Mumbai",
  category: "Concert",
  startsAt: "2026-12-19T20:00:00.000+05:30",
  ticketPriceMinor: 125_000,
  capacity: 120,
  seatsAvailable: 34,
  description: null,
  coverImageUrl: null,
  galleryImageUrls: [],
  latitude: null,
  longitude: null,
};

// What the API returns after adding five seats: both counters move together.
const expandedEvent: PublicEvent = {
  ...baseEvent,
  capacity: 125,
  seatsAvailable: 39,
};

function renderAddSeats(
  overrides: Partial<PublicEvent> = {},
): { onUpdated: ReturnType<typeof vi.fn>; trigger: HTMLElement } {
  const onUpdated = vi.fn();

  render(
    <MemoryRouter>
      <AddSeatsButton
        event={{ ...baseEvent, ...overrides }}
        onUpdated={onUpdated}
      />
    </MemoryRouter>,
  );

  return {
    onUpdated,
    trigger: screen.getByRole("button", { name: "Add seats" }),
  };
}

function renderArchive(
  overrides: Partial<PublicEvent> = {},
): { onArchived: ReturnType<typeof vi.fn>; trigger: HTMLElement } {
  const onArchived = vi.fn();

  render(
    <MemoryRouter>
      <ArchiveEventButton
        event={{ ...baseEvent, ...overrides }}
        onArchived={onArchived}
      />
    </MemoryRouter>,
  );

  return {
    onArchived,
    trigger: screen.getByRole("button", { name: "Archive" }),
  };
}

async function openDialog(
  user: UserEvent,
  trigger: HTMLElement,
): Promise<HTMLElement> {
  await user.click(trigger);

  return screen.getByRole("dialog");
}

// Reads the <dd> beside a summary term so assertions stay about content, not
// about the chosen list markup.
function summaryValue(dialog: HTMLElement, term: string): string {
  const label = within(dialog).getByText(term);

  return label.parentElement?.querySelector("dd")?.textContent ?? "";
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("add seats dialog", () => {
  it("shows the current inventory and previews the resulting capacity", async () => {
    const { trigger } = renderAddSeats();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    expect(
      within(dialog).getByRole("heading", { name: "Add seats" }),
    ).toBeInTheDocument();
    expect(dialog).toHaveTextContent(baseEvent.name);
    expect(dialog).toHaveTextContent(formatEventDate(baseEvent.startsAt));
    expect(summaryValue(dialog, "Capacity")).toBe("120");
    expect(summaryValue(dialog, "Seats available")).toBe("34");
    expect(summaryValue(dialog, "Resulting capacity")).toBe("—");

    await user.type(within(dialog).getByLabelText("Seats to add"), "5");

    expect(summaryValue(dialog, "Resulting capacity")).toBe("125");
  });

  it("does not preview a capacity beyond the supported integer", async () => {
    const { trigger } = renderAddSeats({
      capacity: POSTGRES_INTEGER_MAX,
      seatsAvailable: POSTGRES_INTEGER_MAX,
    });
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.type(within(dialog).getByLabelText("Seats to add"), "1");

    expect(summaryValue(dialog, "Resulting capacity")).toBe("—");
  });

  it("blocks blank, fractional, zero, negative and overflowing quantities", async () => {
    const addSpy = vi.spyOn(api.events, "addSeats");
    const { trigger } = renderAddSeats();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);
    const input = within(dialog).getByLabelText("Seats to add");
    const submit = within(dialog).getByRole("button", { name: "Add seats" });

    await user.click(submit);

    expect(
      within(dialog).getByText("Enter the number of seats to add."),
    ).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(addSpy).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "2.5" } });
    await user.click(submit);

    expect(
      within(dialog).getByText("Enter a whole number of seats."),
    ).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "0" } });
    await user.click(submit);

    expect(
      within(dialog).getByText("Add at least one seat."),
    ).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "-3" } });
    await user.click(submit);

    expect(
      within(dialog).getByText("Add at least one seat."),
    ).toBeInTheDocument();

    fireEvent.change(input, {
      target: { value: String(POSTGRES_INTEGER_MAX) },
    });
    await user.click(submit);

    expect(
      within(dialog).getByText("Capacity cannot exceed 2,147,483,647."),
    ).toBeInTheDocument();
    expect(addSpy).not.toHaveBeenCalled();
    expect(
      within(dialog).getByRole("heading", { name: "Add seats" }),
    ).toBeInTheDocument();
  });

  it("sends the quantity, hands the returned event back and closes", async () => {
    const addSpy = vi
      .spyOn(api.events, "addSeats")
      .mockResolvedValue({ event: expandedEvent });
    const { onUpdated, trigger } = renderAddSeats();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.type(within(dialog).getByLabelText("Seats to add"), "5");
    await user.click(
      within(dialog).getByRole("button", { name: "Add seats" }),
    );

    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(expandedEvent));
    expect(addSpy).toHaveBeenCalledTimes(1);
    expect(addSpy).toHaveBeenCalledWith(baseEvent.id, { seats: 5 });
    expect(
      screen.queryByRole("heading", { name: "Add seats" }),
    ).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("blocks a duplicate submission while the request is pending", async () => {
    let resolveAdd!: (value: { event: PublicEvent }) => void;
    const pendingAdd = new Promise<{ event: PublicEvent }>((resolve) => {
      resolveAdd = resolve;
    });
    const addSpy = vi
      .spyOn(api.events, "addSeats")
      .mockReturnValue(pendingAdd);
    const { onUpdated, trigger } = renderAddSeats();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.type(within(dialog).getByLabelText("Seats to add"), "5");

    const submit = within(dialog).getByRole("button", { name: "Add seats" });

    // Both clicks happen before React can repaint the disabled state, so only
    // the in-flight ref can stop the second submission.
    await act(async () => {
      fireEvent.click(submit);
      fireEvent.click(submit);
    });

    expect(addSpy).toHaveBeenCalledTimes(1);
    expect(
      within(dialog).getByRole("button", { name: "Adding…" }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole("button", { name: "Cancel" }),
    ).toBeDisabled();
    expect(within(dialog).getByLabelText("Seats to add")).toBeDisabled();
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(onUpdated).not.toHaveBeenCalled();

    await act(async () => {
      resolveAdd({ event: expandedEvent });
    });

    await waitFor(() => expect(onUpdated).toHaveBeenCalledTimes(1));
    expect(addSpy).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole("heading", { name: "Add seats" }),
    ).not.toBeInTheDocument();
  });

  it("explains a server-side capacity overflow without closing", async () => {
    vi.spyOn(api.events, "addSeats").mockRejectedValue(
      new ApiError(409, "SEAT_CAPACITY_OVERFLOW", "overflow"),
    );
    const { trigger } = renderAddSeats();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.type(within(dialog).getByLabelText("Seats to add"), "5");
    await user.click(
      within(dialog).getByRole("button", { name: "Add seats" }),
    );

    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "Adding those seats would exceed the supported capacity.",
      ),
    );
    expect(
      within(dialog).getByRole("heading", { name: "Add seats" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Add seats" }),
    ).toBeEnabled();
  });

  it("explains a started event and stops offering the submission", async () => {
    vi.spyOn(api.events, "addSeats").mockRejectedValue(
      new ApiError(409, "EVENT_ALREADY_STARTED", "started"),
    );
    const { trigger } = renderAddSeats();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.type(within(dialog).getByLabelText("Seats to add"), "5");
    await user.click(
      within(dialog).getByRole("button", { name: "Add seats" }),
    );

    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "This event has already started, so seats cannot be added.",
      ),
    );
    expect(
      within(dialog).getByRole("button", { name: "Add seats" }),
    ).toBeDisabled();
  });

  it("sends an expired session to a full-page sign in", async () => {
    vi.spyOn(api.events, "addSeats").mockRejectedValue(
      new ApiError(401, "UNAUTHENTICATED", "unauthenticated"),
    );
    const { trigger } = renderAddSeats();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.type(within(dialog).getByLabelText("Seats to add"), "5");
    await user.click(
      within(dialog).getByRole("button", { name: "Add seats" }),
    );

    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "Your session has ended. Sign in again to manage this event.",
      ),
    );

    const link = within(dialog).getByRole("link", { name: "Sign in" });
    expect(link).toHaveAttribute("href", "/login");
    // reloadDocument: a client-side link would bounce off the stale provider.
    expect(link).not.toHaveAttribute("data-discover");
  });

  it("retries a network failure", async () => {
    const addSpy = vi
      .spyOn(api.events, "addSeats")
      .mockRejectedValue(new ApiError(0, "NETWORK_ERROR", "offline"));
    const { trigger } = renderAddSeats();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.type(within(dialog).getByLabelText("Seats to add"), "5");
    await user.click(
      within(dialog).getByRole("button", { name: "Add seats" }),
    );

    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "Cannot reach the server. Check your connection and try again.",
      ),
    );

    await user.click(
      within(dialog).getByRole("button", { name: "Try again" }),
    );

    await waitFor(() => expect(addSpy).toHaveBeenCalledTimes(2));
    expect(addSpy).toHaveBeenLastCalledWith(baseEvent.id, { seats: 5 });
  });

  it("retries a server failure and closes on the successful response", async () => {
    const addSpy = vi
      .spyOn(api.events, "addSeats")
      .mockRejectedValueOnce(new ApiError(503, "UNAVAILABLE", "unavailable"))
      .mockResolvedValueOnce({ event: expandedEvent });
    const { onUpdated, trigger } = renderAddSeats();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.type(within(dialog).getByLabelText("Seats to add"), "5");
    await user.click(
      within(dialog).getByRole("button", { name: "Add seats" }),
    );

    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "We could not add seats to this event.",
      ),
    );

    await user.click(
      within(dialog).getByRole("button", { name: "Try again" }),
    );

    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(expandedEvent));
    expect(addSpy).toHaveBeenCalledTimes(2);
    expect(
      screen.queryByRole("heading", { name: "Add seats" }),
    ).not.toBeInTheDocument();
  });

  it("keeps focus inside the dialog and returns it on Escape", async () => {
    const { trigger } = renderAddSeats();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);
    const input = within(dialog).getByLabelText("Seats to add");
    const cancel = within(dialog).getByRole("button", { name: "Cancel" });
    const submit = within(dialog).getByRole("button", { name: "Add seats" });

    // Focus opens on the non-destructive control.
    expect(cancel).toHaveFocus();

    await user.tab();
    expect(submit).toHaveFocus();
    await user.tab();
    expect(input).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.tab({ shift: true });
    expect(input).toHaveFocus();

    await user.keyboard("{Escape}");

    expect(
      screen.queryByRole("heading", { name: "Add seats" }),
    ).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});

describe("archive dialog", () => {
  it("explains the consequences before confirming", async () => {
    const { trigger } = renderArchive();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    expect(
      within(dialog).getByRole("heading", { name: "Archive this event?" }),
    ).toBeInTheDocument();
    expect(dialog).toHaveTextContent(baseEvent.name);
    expect(dialog).toHaveTextContent(formatEventDate(baseEvent.startsAt));
    expect(dialog).toHaveTextContent("disappears from discovery");
    expect(dialog).toHaveTextContent(baseEvent.eventCode);
    expect(dialog).toHaveTextContent("stays reserved");
    expect(dialog).toHaveTextContent("remain in attendees' history");
    expect(dialog).toHaveTextContent(
      "An event with confirmed bookings cannot be archived.",
    );
    expect(
      within(dialog).getByRole("button", { name: "Keep event" }),
    ).toHaveFocus();
  });

  it("closes from Keep event without archiving and restores focus", async () => {
    const archiveSpy = vi.spyOn(api.events, "archive");
    const { onArchived, trigger } = renderArchive();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.click(
      within(dialog).getByRole("button", { name: "Keep event" }),
    );

    expect(
      screen.queryByRole("heading", { name: "Archive this event?" }),
    ).not.toBeInTheDocument();
    expect(archiveSpy).not.toHaveBeenCalled();
    expect(onArchived).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();
  });

  it("archives once, closes, then asks the page to refresh", async () => {
    const archiveSpy = vi
      .spyOn(api.events, "archive")
      .mockResolvedValue(undefined);
    const { onArchived, trigger } = renderArchive();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.click(
      within(dialog).getByRole("button", { name: "Archive event" }),
    );

    await waitFor(() => expect(onArchived).toHaveBeenCalledTimes(1));
    expect(archiveSpy).toHaveBeenCalledTimes(1);
    expect(archiveSpy).toHaveBeenCalledWith(baseEvent.id);
    expect(
      screen.queryByRole("heading", { name: "Archive this event?" }),
    ).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("blocks a duplicate archive while the request is pending", async () => {
    let resolveArchive!: () => void;
    const pendingArchive = new Promise<void>((resolve) => {
      resolveArchive = resolve;
    });
    const archiveSpy = vi
      .spyOn(api.events, "archive")
      .mockReturnValue(pendingArchive);
    const { onArchived, trigger } = renderArchive();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);
    const confirm = within(dialog).getByRole("button", {
      name: "Archive event",
    });

    await act(async () => {
      fireEvent.click(confirm);
      fireEvent.click(confirm);
    });

    expect(archiveSpy).toHaveBeenCalledTimes(1);
    expect(
      within(dialog).getByRole("button", { name: "Archiving…" }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole("button", { name: "Keep event" }),
    ).toBeDisabled();
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(onArchived).not.toHaveBeenCalled();

    // Pending work must not be dismissed from underneath its response.
    await user.keyboard("{Escape}");
    expect(
      within(dialog).getByRole("heading", { name: "Archive this event?" }),
    ).toBeInTheDocument();

    await act(async () => {
      resolveArchive();
    });

    await waitFor(() => expect(onArchived).toHaveBeenCalledTimes(1));
    expect(archiveSpy).toHaveBeenCalledTimes(1);
  });

  it("explains a started event without closing", async () => {
    vi.spyOn(api.events, "archive").mockRejectedValue(
      new ApiError(409, "EVENT_ALREADY_STARTED", "started"),
    );
    const { onArchived, trigger } = renderArchive();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.click(
      within(dialog).getByRole("button", { name: "Archive event" }),
    );

    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "This event has already started, so it cannot be archived.",
      ),
    );
    expect(
      within(dialog).getByRole("heading", { name: "Archive this event?" }),
    ).toBeInTheDocument();
    expect(onArchived).not.toHaveBeenCalled();
  });

  it("keeps a confirmed-booking refusal open without refreshing", async () => {
    vi.spyOn(api.events, "archive").mockRejectedValue(
      new ApiError(409, "EVENT_HAS_CONFIRMED_BOOKINGS", "confirmed bookings"),
    );
    const { onArchived, trigger } = renderArchive();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.click(
      within(dialog).getByRole("button", { name: "Archive event" }),
    );

    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "This event has confirmed bookings, so it cannot be archived. Cancel those bookings first.",
      ),
    );
    expect(
      within(dialog).getByRole("button", { name: "Archive event" }),
    ).toBeDisabled();
    expect(onArchived).not.toHaveBeenCalled();

    await user.click(
      within(dialog).getByRole("button", { name: "Keep event" }),
    );

    expect(
      screen.queryByRole("heading", { name: "Archive this event?" }),
    ).not.toBeInTheDocument();
    expect(onArchived).not.toHaveBeenCalled();
  });

  it("refreshes a missing event only after the dialog closes", async () => {
    vi.spyOn(api.events, "archive").mockRejectedValue(
      new ApiError(404, "NOT_FOUND", "not found"),
    );
    const { onArchived, trigger } = renderArchive();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.click(
      within(dialog).getByRole("button", { name: "Archive event" }),
    );

    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "This event is no longer available.",
      ),
    );
    expect(onArchived).not.toHaveBeenCalled();

    await user.click(
      within(dialog).getByRole("button", { name: "Keep event" }),
    );

    await waitFor(() => expect(onArchived).toHaveBeenCalledTimes(1));
    expect(
      screen.queryByRole("heading", { name: "Archive this event?" }),
    ).not.toBeInTheDocument();
  });

  it("sends an expired session to a full-page sign in", async () => {
    vi.spyOn(api.events, "archive").mockRejectedValue(
      new ApiError(401, "UNAUTHENTICATED", "unauthenticated"),
    );
    const { trigger } = renderArchive();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.click(
      within(dialog).getByRole("button", { name: "Archive event" }),
    );

    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "Your session has ended. Sign in again to manage this event.",
      ),
    );

    const link = within(dialog).getByRole("link", { name: "Sign in" });
    expect(link).toHaveAttribute("href", "/login");
    expect(link).not.toHaveAttribute("data-discover");
  });

  it("keeps focus inside the dialog and returns it on Escape", async () => {
    const { trigger } = renderArchive();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);
    const keep = within(dialog).getByRole("button", { name: "Keep event" });
    const confirm = within(dialog).getByRole("button", {
      name: "Archive event",
    });

    expect(keep).toHaveFocus();
    await user.tab();
    expect(confirm).toHaveFocus();
    await user.tab();
    expect(keep).toHaveFocus();

    await user.keyboard("{Escape}");

    expect(
      screen.queryByRole("heading", { name: "Archive this event?" }),
    ).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
