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
import type { PublicEvent } from "@app/contracts";
import { ApiError, api } from "../../../lib/api";
import {
  CreateEventButton,
  EditEventButton,
} from "../components/event-form";
import {
  fromLocalDateTimeInput,
  toLocalDateTimeInput,
} from "../event-form-utils";

// Real-shaped contract fixtures: the dialogs render exactly what the API
// returns, including stored metadata that an edit must round-trip.
const storedEvent: PublicEvent = {
  id: "6f0e0e5e-7c55-4a0e-9b2d-0f1b2c3d4e5f",
  eventCode: "EVT-JAZZ-01",
  name: "Jazz Night",
  venue: "The Blue Room, Mumbai",
  category: "Concert",
  startsAt: "2026-12-19T20:00:00.000+05:30",
  ticketPriceMinor: 125_050,
  capacity: 120,
  seatsAvailable: 42,
  description: "An intimate evening of standards.",
  coverImageUrl: "/images/catalog/jazz-club.webp",
  galleryImageUrls: [
    "/images/galleries/theatre/one.webp",
    "/images/galleries/theatre/two.webp",
  ],
  latitude: 19.076,
  longitude: 72.8777,
};

const createdEvent: PublicEvent = {
  ...storedEvent,
  id: "0f5c2d1e-3a4b-4c5d-8e9f-a0b1c2d3e4f5",
  eventCode: "EVT-OPERA-9",
  name: "Opera Gala",
  venue: "Royal Opera House, Mumbai",
  category: "Theatre",
  startsAt: fromLocalDateTimeInput("2027-02-14T19:30"),
  ticketPriceMinor: 125_050,
  capacity: 80,
  seatsAvailable: 80,
  description: null,
  coverImageUrl: null,
  galleryImageUrls: [],
  latitude: null,
  longitude: null,
};

function renderCreate(): {
  onSaved: ReturnType<typeof vi.fn>;
  trigger: HTMLElement;
} {
  const onSaved = vi.fn();

  render(
    <MemoryRouter>
      <CreateEventButton onSaved={onSaved} />
    </MemoryRouter>,
  );

  return {
    onSaved,
    trigger: screen.getByRole("button", { name: "Create event" }),
  };
}

function renderEdit(): {
  onSaved: ReturnType<typeof vi.fn>;
  trigger: HTMLElement;
} {
  const onSaved = vi.fn();

  render(
    <MemoryRouter>
      <EditEventButton event={storedEvent} onSaved={onSaved} />
    </MemoryRouter>,
  );

  return {
    onSaved,
    trigger: screen.getByRole("button", { name: "Edit" }),
  };
}

async function openDialog(
  user: UserEvent,
  trigger: HTMLElement,
): Promise<HTMLElement> {
  await user.click(trigger);

  return screen.getByRole("dialog");
}

async function fill(
  user: UserEvent,
  scope: HTMLElement,
  label: string,
  value: string,
): Promise<void> {
  const input = within(scope).getByLabelText(label);

  await user.clear(input);

  if (value !== "") {
    await user.type(input, value);
  }
}

function changeStart(scope: HTMLElement, value: string): void {
  fireEvent.change(within(scope).getByLabelText("Starts at"), {
    target: { value },
  });
}

async function fillRequiredCreateFields(
  user: UserEvent,
  dialog: HTMLElement,
  overrides?: { price?: string; capacity?: string },
): Promise<void> {
  await fill(user, dialog, "Event code", "EVT-OPERA-9");
  await fill(user, dialog, "Event name", "Opera Gala");
  await fill(user, dialog, "Venue", "Royal Opera House, Mumbai");
  await fill(user, dialog, "Category", "Theatre");
  changeStart(dialog, "2027-02-14T19:30");
  await fill(user, dialog, "Ticket price (₹)", overrides?.price ?? "1250.50");
  await fill(user, dialog, "Capacity", overrides?.capacity ?? "80");
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("create event dialog", () => {
  it("focuses the first field and labels the dialog", async () => {
    renderCreate();
    const user = userEvent.setup();
    const dialog = await openDialog(user, screen.getByRole("button", {
      name: "Create event",
    }));

    expect(
      within(dialog).getByRole("heading", { name: "Create event" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Event code")).toHaveFocus();
  });

  it("sends an explicit payload and closes after a successful create", async () => {
    const create = vi
      .spyOn(api.events, "create")
      .mockResolvedValue({ event: createdEvent });
    const { onSaved, trigger } = renderCreate();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await fillRequiredCreateFields(user, dialog);
    await user.click(
      within(dialog).getByRole("button", { name: "Create event" }),
    );

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(createdEvent));

    const expectedStart = fromLocalDateTimeInput("2027-02-14T19:30");
    expect(expectedStart).not.toBe("");

    // The code is canonicalized by the shared contract before it is sent.
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      eventCode: "EVT-OPERA-9",
      name: "Opera Gala",
      venue: "Royal Opera House, Mumbai",
      category: "Theatre",
      startsAt: expectedStart,
      ticketPriceMinor: 125_050,
      capacity: 80,
      description: null,
      coverImageUrl: null,
      galleryImageUrls: [],
      latitude: null,
      longitude: null,
    });

    expect(
      screen.queryByRole("heading", { name: "Create event" }),
    ).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("blocks blank required fields without calling the API", async () => {
    const create = vi.spyOn(api.events, "create");
    renderCreate();
    const user = userEvent.setup();
    const dialog = await openDialog(user, screen.getByRole("button", {
      name: "Create event",
    }));

    await user.click(
      within(dialog).getByRole("button", { name: "Create event" }),
    );

    expect(create).not.toHaveBeenCalled();
    expect(within(dialog).getByText("Enter an event code.")).toBeInTheDocument();
    expect(within(dialog).getByText("Enter an event name.")).toBeInTheDocument();
    expect(within(dialog).getByText("Enter a venue.")).toBeInTheDocument();
    expect(within(dialog).getByText("Enter a category.")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Enter a valid start date and time."),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Enter a ticket price.")).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Enter a whole number between 1 and 2147483647.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Event code")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("blocks an invalid price and capacity, then recovers", async () => {
    const create = vi
      .spyOn(api.events, "create")
      .mockResolvedValue({
        event: { ...createdEvent, ticketPriceMinor: 1_234, capacity: 10 },
      });
    const { onSaved } = renderCreate();
    const user = userEvent.setup();
    const dialog = await openDialog(user, screen.getByRole("button", {
      name: "Create event",
    }));

    await fillRequiredCreateFields(user, dialog, {
      price: "12.345",
      capacity: "0",
    });
    await user.click(
      within(dialog).getByRole("button", { name: "Create event" }),
    );

    expect(create).not.toHaveBeenCalled();
    expect(
      within(dialog).getByText(
        "Enter a price with up to 2 decimal places, for example 1250.50.",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Enter a whole number between 1 and 2147483647.",
      ),
    ).toBeInTheDocument();

    await fill(user, dialog, "Ticket price (₹)", "12.34");
    await fill(user, dialog, "Capacity", "10");
    await user.click(
      within(dialog).getByRole("button", { name: "Create event" }),
    );

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ ticketPriceMinor: 1_234, capacity: 10 }),
    );
  });

  it("previews only a safe cover URL", async () => {
    renderCreate();
    const user = userEvent.setup();
    const dialog = await openDialog(user, screen.getByRole("button", {
      name: "Create event",
    }));
    const cover = within(dialog).getByLabelText("Cover image URL");

    await user.type(cover, "/images/catalog/live-concert.webp");

    expect(
      dialog.querySelector('img[src="/images/catalog/live-concert.webp"]'),
    ).not.toBeNull();

    await user.clear(cover);
    await user.type(cover, "javascript:alert(1)");

    expect(dialog.querySelector("img")).toBeNull();
    expect(
      within(dialog).getByText("Preview unavailable for this URL."),
    ).toBeInTheDocument();
  });
});

describe("edit event dialog", () => {
  it("initializes every field from the stored event and hides capacity input", async () => {
    renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(
      user,
      screen.getByRole("button", { name: "Edit" }),
    );

    expect(
      within(dialog).getByRole("heading", { name: "Edit event" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Event code")).toHaveValue(
      storedEvent.eventCode,
    );
    expect(within(dialog).getByLabelText("Event name")).toHaveValue(
      storedEvent.name,
    );
    expect(within(dialog).getByLabelText("Venue")).toHaveValue(
      storedEvent.venue,
    );
    expect(within(dialog).getByLabelText("Category")).toHaveValue(
      storedEvent.category,
    );
    expect(within(dialog).getByLabelText("Starts at")).toHaveValue(
      toLocalDateTimeInput(storedEvent.startsAt),
    );
    expect(within(dialog).getByLabelText("Ticket price (₹)")).toHaveValue(
      1250.5,
    );
    expect(within(dialog).getByLabelText("Description")).toHaveValue(
      storedEvent.description,
    );
    expect(within(dialog).getByLabelText("Cover image URL")).toHaveValue(
      storedEvent.coverImageUrl,
    );
    expect(within(dialog).getByLabelText("Latitude")).toHaveValue(19.076);
    expect(within(dialog).getByLabelText("Longitude")).toHaveValue(72.8777);
    expect(
      within(dialog).getAllByRole("button", { name: /^Remove image/ }),
    ).toHaveLength(2);
    expect(
      within(dialog).getByText(
        /Capacity 120 · 42 available — use Add seats to increase inventory\./,
      ),
    ).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Capacity")).not.toBeInTheDocument();
  });

  it("sends explicit metadata, keeps the stored start and omits capacity", async () => {
    const update = vi
      .spyOn(api.events, "update")
      .mockResolvedValue({ event: storedEvent });
    const { onSaved } = renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(
      user,
      screen.getByRole("button", { name: "Edit" }),
    );

    await fill(user, dialog, "Description", "New copy for the listing.");
    await user.click(
      within(dialog).getByRole("button", { name: "Save changes" }),
    );

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(storedEvent));
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(storedEvent.id, {
      eventCode: storedEvent.eventCode,
      name: storedEvent.name,
      venue: storedEvent.venue,
      category: storedEvent.category,
      startsAt: storedEvent.startsAt,
      ticketPriceMinor: storedEvent.ticketPriceMinor,
      description: "New copy for the listing.",
      coverImageUrl: storedEvent.coverImageUrl,
      galleryImageUrls: storedEvent.galleryImageUrls,
      latitude: storedEvent.latitude,
      longitude: storedEvent.longitude,
    });
    expect(update.mock.calls[0][1]).not.toHaveProperty("capacity");
  });

  it("clears a description with null instead of omitting it", async () => {
    const update = vi
      .spyOn(api.events, "update")
      .mockResolvedValue({ event: { ...storedEvent, description: null } });
    renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(
      user,
      screen.getByRole("button", { name: "Edit" }),
    );

    await fill(user, dialog, "Description", "");
    await user.click(
      within(dialog).getByRole("button", { name: "Save changes" }),
    );

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1]).toMatchObject({
      description: null,
    });
  });

  it("sends the remaining gallery URLs when one image is removed", async () => {
    const update = vi
      .spyOn(api.events, "update")
      .mockResolvedValue({ event: storedEvent });
    renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(
      user,
      screen.getByRole("button", { name: "Edit" }),
    );

    await user.click(
      within(dialog).getByRole("button", { name: "Remove image 1" }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Save changes" }),
    );

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1]).toMatchObject({
      galleryImageUrls: [storedEvent.galleryImageUrls[1]],
    });
  });

  it("sends an explicit empty gallery after every image is removed", async () => {
    const update = vi
      .spyOn(api.events, "update")
      .mockResolvedValue({ event: storedEvent });
    renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(
      user,
      screen.getByRole("button", { name: "Edit" }),
    );

    await user.click(
      within(dialog).getByRole("button", { name: "Remove image 1" }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Remove image 1" }),
    );

    expect(
      within(dialog).getByText("No gallery images yet."),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Save changes" }),
    );

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1]).toMatchObject({
      galleryImageUrls: [],
    });
  });

  it("requires coordinates as a pair and clears both when emptied", async () => {
    const update = vi
      .spyOn(api.events, "update")
      .mockResolvedValue({ event: storedEvent });
    renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(
      user,
      screen.getByRole("button", { name: "Edit" }),
    );

    await fill(user, dialog, "Longitude", "");
    await user.click(
      within(dialog).getByRole("button", { name: "Save changes" }),
    );

    expect(update).not.toHaveBeenCalled();
    expect(
      within(dialog).getByText(
        "Enter both latitude and longitude, or clear both.",
      ),
    ).toBeInTheDocument();

    await fill(user, dialog, "Latitude", "");
    await user.click(
      within(dialog).getByRole("button", { name: "Save changes" }),
    );

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1]).toMatchObject({
      latitude: null,
      longitude: null,
    });
  });

  it("sends a new instant only when the start actually changes", async () => {
    const update = vi
      .spyOn(api.events, "update")
      .mockResolvedValue({ event: storedEvent });
    renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(
      user,
      screen.getByRole("button", { name: "Edit" }),
    );

    changeStart(dialog, "2027-01-05T18:30");
    await user.click(
      within(dialog).getByRole("button", { name: "Save changes" }),
    );

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    const payload = update.mock.calls[0][1];

    expect(payload.startsAt).toBe(fromLocalDateTimeInput("2027-01-05T18:30"));
    expect(payload.startsAt).not.toBe(storedEvent.startsAt);
  });

  it("reports a duplicate event code on the field and stays open", async () => {
    vi.spyOn(api.events, "update").mockRejectedValue(
      new ApiError(409, "EVENT_CODE_IN_USE", "Event code already in use."),
    );
    renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(
      user,
      screen.getByRole("button", { name: "Edit" }),
    );

    await fill(user, dialog, "Event code", "EVT-NOIR-01");
    await user.click(
      within(dialog).getByRole("button", { name: "Save changes" }),
    );

    expect(
      await within(dialog).findByText("That event code is already in use."),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Event code")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(
      within(dialog).getByRole("heading", { name: "Edit event" }),
    ).toBeInTheDocument();
  });

  it("reports a confirmed-booking reschedule conflict on the start field", async () => {
    vi.spyOn(api.events, "update").mockRejectedValue(
      new ApiError(409, "EVENT_HAS_CONFIRMED_BOOKINGS", "Booked event."),
    );
    renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(
      user,
      screen.getByRole("button", { name: "Edit" }),
    );

    changeStart(dialog, "2027-01-05T18:30");
    await user.click(
      within(dialog).getByRole("button", { name: "Save changes" }),
    );

    expect(
      await within(dialog).findByText(
        "Events with confirmed bookings cannot be rescheduled.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Starts at")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("offers a full document sign-in when the session has ended", async () => {
    vi.spyOn(api.events, "update").mockRejectedValue(
      new ApiError(401, "UNAUTHENTICATED", "Authentication required."),
    );
    renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(
      user,
      screen.getByRole("button", { name: "Edit" }),
    );

    await user.click(
      within(dialog).getByRole("button", { name: "Save changes" }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Your session has ended. Sign in again to manage events.",
    );
    expect(
      within(dialog).getByRole("link", { name: "Sign in" }),
    ).toHaveAttribute("href", "/login");
  });

  it("offers a retry after a network failure and resubmits", async () => {
    const update = vi
      .spyOn(api.events, "update")
      .mockRejectedValueOnce(new ApiError(0, "NETWORK_ERROR", "No response."))
      .mockResolvedValueOnce({ event: storedEvent });
    const { onSaved } = renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(
      user,
      screen.getByRole("button", { name: "Edit" }),
    );

    await user.click(
      within(dialog).getByRole("button", { name: "Save changes" }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Cannot reach the server. Check your connection and try again.",
    );

    await user.click(
      within(dialog).getByRole("button", { name: "Try again" }),
    );

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledTimes(2);
    expect(update.mock.calls[0]).toEqual(update.mock.calls[1]);
  });

  it("submits once while a save is pending and disables the dialog actions", async () => {
    let resolveUpdate!: (value: { event: PublicEvent }) => void;
    const pendingUpdate = new Promise<{ event: PublicEvent }>((resolve) => {
      resolveUpdate = resolve;
    });
    const update = vi
      .spyOn(api.events, "update")
      .mockReturnValue(pendingUpdate);
    const { onSaved } = renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(
      user,
      screen.getByRole("button", { name: "Edit" }),
    );
    const save = within(dialog).getByRole("button", {
      name: "Save changes",
    });

    // Both clicks land before React can repaint the disabled state, so only
    // the in-flight ref can block the second submission.
    await act(async () => {
      fireEvent.click(save);
      fireEvent.click(save);
    });

    expect(update).toHaveBeenCalledTimes(1);
    expect(
      within(dialog).getByRole("button", { name: "Saving…" }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole("button", { name: "Cancel" }),
    ).toBeDisabled();
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(onSaved).not.toHaveBeenCalled();

    await act(async () => {
      resolveUpdate({ event: storedEvent });
    });

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole("heading", { name: "Edit event" }),
    ).not.toBeInTheDocument();
  });

  it("closes from Cancel without saving and returns focus to the trigger", async () => {
    const update = vi.spyOn(api.events, "update");
    const { trigger } = renderEdit();
    const user = userEvent.setup();
    const dialog = await openDialog(user, trigger);

    await user.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );

    expect(update).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("heading", { name: "Edit event" }),
    ).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
