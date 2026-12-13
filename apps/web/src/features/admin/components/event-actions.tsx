import { useEffect, useId, useRef, useState } from "react";
import type * as React from "react";
import { POSTGRES_INTEGER_MAX } from "@app/contracts";
import type { PublicEvent } from "@app/contracts";
import { Link } from "react-router-dom";
import { Button, Field, Input } from "../../../components/ui";
import { ApiError, api } from "../../../lib/api";
import { formatEventDate } from "../../events/event-format";

/**
 * One mutation failure, already reduced to what a dialog can render.
 *
 * `settled` marks a response that proves the action can never succeed from
 * this dialog (started event, archived row, confirmed bookings), so the
 * confirm action is disabled instead of inviting a pointless retry.
 * `signIn` adds a full-document sign-in link and `retryable` adds Try again.
 */
interface ActionFeedback {
  message: string;
  retryable?: boolean;
  signIn?: boolean;
  settled?: boolean;
  /** The dialog's row is provably stale and should be refreshed on close. */
  refresh?: boolean;
}

// Single-submission guard shared by both dialogs: the ref blocks a second
// click that lands before React repaints the disabled button.
function useInFlightGuard() {
  const inFlight = useRef(false);

  return {
    begin(): boolean {
      if (inFlight.current) {
        return false;
      }

      inFlight.current = true;
      return true;
    },
    end(): void {
      inFlight.current = false;
    },
    isBusy(): boolean {
      return inFlight.current;
    },
  };
}

/**
 * Native modal shell shared by both inventory dialogs.
 *
 * The trigger and the dialog are siblings in each consumer, so the trigger
 * stays mounted while the panel is open and closing can return focus to the
 * exact button the reader opened. The panel is only rendered while open, so a
 * closed dialog never exposes stale content to assistive tech.
 */
function DialogFrame({
  open,
  busy,
  labelledBy,
  describedBy,
  triggerRef,
  initialFocusRef,
  onRequestClose,
  children,
}: {
  open: boolean;
  busy: boolean;
  labelledBy: string;
  describedBy: string;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  initialFocusRef: React.RefObject<HTMLButtonElement | null>;
  onRequestClose: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (open) {
      // Call showModal first: an already-open dialog rejects it. Engines
      // without the method (jsdom) fall back to the plain open attribute,
      // which still exposes the content to assistive tech and tests.
      try {
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else {
          dialog.setAttribute("open", "");
        }
      } catch {
        dialog.setAttribute("open", "");
      }
      wasOpen.current = true;
      // Focus the non-destructive control first so Enter cannot fire the
      // mutation before the reader has seen the consequences.
      initialFocusRef.current?.focus();
      return;
    }

    if (dialog.open) {
      dialog.close?.();
    }
    dialog.removeAttribute("open");

    if (wasOpen.current) {
      wasOpen.current = false;
      triggerRef.current?.focus();
    }
  }, [open, initialFocusRef, triggerRef]);

  // The modal layer stops interaction, but the page behind can still scroll on
  // touch and trackpad gestures; lock it while a dialog is open.
  useEffect(() => {
    if (!open) {
      return;
    }

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  function handleKeyDown(event: React.KeyboardEvent<HTMLDialogElement>): void {
    if (event.key === "Escape") {
      // Native cancel is handled separately; this keeps focus order and state
      // in step where the cancel event is unavailable.
      event.preventDefault();
      onRequestClose();
      return;
    }

    // A native modal makes the page inert but still lets Tab reach the browser
    // chrome. Wrapping at the ends keeps focus on the dialog controls.
    if (event.key !== "Tab" || !dialogRef.current) {
      return;
    }

    const focusable = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(
        "button:not([disabled]), input:not([disabled]), a[href]",
      ),
    );

    if (focusable.length === 0) {
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={open ? labelledBy : undefined}
      aria-describedby={open ? describedBy : undefined}
      aria-busy={busy}
      onCancel={(event) => {
        // Own the close path so React state, not the browser default, decides
        // whether the dialog disappears.
        event.preventDefault();
        onRequestClose();
      }}
      onClick={(event) => {
        // A click on the dialog itself is a backdrop click; the panel stops
        // propagation so interacting with its controls is safe.
        if (event.target === dialogRef.current) {
          onRequestClose();
        }
      }}
      onKeyDown={handleKeyDown}
      className="m-auto w-[min(520px,calc(100%_-_26px))] max-w-none border-0 bg-transparent p-0 text-ink backdrop:bg-ink/80"
    >
      {open ? (
        <div
          className="grid gap-4 rounded-card border border-line bg-paper p-5"
          onClick={(event) => event.stopPropagation()}
        >
          {children}
        </div>
      ) : null}
    </dialog>
  );
}

function FeedbackNotice({
  feedback,
  pending,
  onRetry,
}: {
  feedback: ActionFeedback;
  pending: boolean;
  onRetry: () => void;
}): React.JSX.Element {
  return (
    <div
      role="alert"
      className="grid gap-2 rounded-lg border border-burnt/50 bg-paper p-3 text-[13px] text-burnt"
    >
      <p>{feedback.message}</p>
      {feedback.signIn ? (
        <Link
          to="/login"
          // A stale auth provider would bounce straight back from /login, so
          // the session error forces a fresh document. A full document
          // navigation also has nothing to discover.
          reloadDocument
          discover="none"
          className="w-fit font-bold text-ink underline decoration-2 underline-offset-2"
        >
          Sign in
        </Link>
      ) : null}
      {feedback.retryable ? (
        <Button
          variant="outline"
          className="w-fit text-ink"
          disabled={pending}
          onClick={onRetry}
        >
          Try again
        </Button>
      ) : null}
    </div>
  );
}

const WHOLE_SEATS = /^-?\d+$/;

type SeatsValidation =
  | { ok: true; seats: number }
  | { ok: false; error: string };

/**
 * Inventory is bounded by the column type, so the browser validates against
 * the same ceiling the API enforces and never sends a value that would become
 * an INTEGER overflow on the server.
 */
function validateSeats(raw: string, capacity: number): SeatsValidation {
  const value = raw.trim();

  if (value === "") {
    return { ok: false, error: "Enter the number of seats to add." };
  }

  if (!WHOLE_SEATS.test(value)) {
    return { ok: false, error: "Enter a whole number of seats." };
  }

  const seats = Number(value);

  if (seats <= 0) {
    return { ok: false, error: "Add at least one seat." };
  }

  if (seats > POSTGRES_INTEGER_MAX - capacity) {
    return { ok: false, error: "Capacity cannot exceed 2,147,483,647." };
  }

  return { ok: true, seats };
}

/** The live preview only shows a sum it can compute exactly. */
function resultingCapacity(raw: string, capacity: number): number | null {
  const value = raw.trim();

  if (!/^\d+$/.test(value)) {
    return null;
  }

  const seats = Number(value);
  const total = capacity + seats;

  return seats > 0 &&
    Number.isSafeInteger(seats) &&
    total <= POSTGRES_INTEGER_MAX
    ? total
    : null;
}

function seatsFeedback(error: unknown): ActionFeedback {
  if (!(error instanceof ApiError)) {
    return { message: "We could not add seats to this event.", retryable: true };
  }

  if (error.code === "SEAT_CAPACITY_OVERFLOW") {
    return {
      message: "Adding those seats would exceed the supported capacity.",
    };
  }

  if (error.code === "EVENT_ALREADY_STARTED") {
    return {
      message:
        "This event has already started, so seats cannot be added.",
      settled: true,
    };
  }

  if (error.status === 0) {
    return {
      message:
        "Cannot reach the server. Check your connection and try again.",
      retryable: true,
    };
  }

  if (error.status === 401) {
    return {
      message: "Your session has ended. Sign in again to manage this event.",
      signIn: true,
    };
  }

  if (error.status === 403) {
    return { message: "You do not have access to manage this event." };
  }

  if (error.status === 404) {
    return { message: "This event is no longer available.", settled: true };
  }

  if (error.status >= 500) {
    return { message: "We could not add seats to this event.", retryable: true };
  }

  return { message: "We could not add seats to this event." };
}

/**
 * Add seats for one event row.
 *
 * Capacity is server-owned: the dialog never edits the local event, it hands
 * the API's returned event to the page so the row and its metrics refresh
 * from the committed state.
 */
export function AddSeatsButton({
  event,
  onUpdated,
}: {
  event: PublicEvent;
  onUpdated: (event: PublicEvent) => void;
}): React.JSX.Element {
  const titleId = useId();
  const descriptionId = useId();
  const seatsId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const guard = useInFlightGuard();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [seats, setSeats] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<ActionFeedback | null>(null);

  const remaining = Math.max(POSTGRES_INTEGER_MAX - event.capacity, 0);
  const result = resultingCapacity(seats, event.capacity);

  function requestClose(): void {
    // While the request is in flight the response must still be able to report
    // its outcome, so close requests are ignored until it settles.
    if (guard.isBusy()) {
      return;
    }

    setOpen(false);
  }

  function startOpen(): void {
    // A previous attempt's input and message must not leak into a new one.
    setSeats("");
    setFieldError(null);
    setFeedback(null);
    setOpen(true);
  }

  async function submit(): Promise<void> {
    // A settled business error can never succeed from this dialog; the
    // disabled button is the visible guard and this covers Enter in the input.
    if (feedback?.settled === true) {
      return;
    }

    if (!guard.begin()) {
      return;
    }

    const validation = validateSeats(seats, event.capacity);

    if (!validation.ok) {
      guard.end();
      setFieldError(validation.error);
      return;
    }

    setPending(true);
    setFieldError(null);
    setFeedback(null);

    try {
      const { event: updated } = await api.events.addSeats(event.id, {
        seats: validation.seats,
      });

      guard.end();
      setPending(false);
      setOpen(false);
      onUpdated(updated);
    } catch (error) {
      guard.end();
      setPending(false);
      setFeedback(seatsFeedback(error));
    }
  }

  return (
    <>
      <Button
        ref={triggerRef}
        variant="outline"
        aria-haspopup="dialog"
        onClick={startOpen}
      >
        Add seats
      </Button>

      <DialogFrame
        open={open}
        busy={pending}
        labelledBy={titleId}
        describedBy={descriptionId}
        triggerRef={triggerRef}
        initialFocusRef={cancelRef}
        onRequestClose={requestClose}
      >
        <h2
          id={titleId}
          className="font-display text-[clamp(1.5rem,4vw,2rem)] font-black leading-[1.05] tracking-[-0.04em]"
        >
          Add seats
        </h2>

        <p
          id={descriptionId}
          className="text-[14px] leading-relaxed text-muted"
        >
          <span className="font-bold text-ink">{event.name}</span> on{" "}
          {formatEventDate(event.startsAt)}. Added seats increase capacity
          without changing the ticket price.
        </p>

        <dl className="grid gap-1.5 rounded-lg bg-sand p-3 text-[13px]">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted">Capacity</dt>
            <dd className="font-bold text-ink">{event.capacity}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted">Seats available</dt>
            <dd className="font-bold text-ink">{event.seatsAvailable}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted">Resulting capacity</dt>
            <dd aria-live="polite" className="font-bold text-ink">
              {result === null ? "—" : result}
            </dd>
          </div>
        </dl>

        <Field
          id={seatsId}
          label="Seats to add"
          hint={
            remaining === 0
              ? "This event is already at the supported capacity."
              : `Up to ${remaining} more seats can be added.`
          }
          error={fieldError ?? undefined}
        >
          <Input
            id={seatsId}
            type="number"
            inputMode="numeric"
            min={1}
            max={remaining}
            step={1}
            value={seats}
            invalid={fieldError !== null}
            disabled={pending}
            aria-describedby={
              fieldError === null
                ? `${seatsId}-hint`
                : `${seatsId}-hint ${seatsId}-error`
            }
            onChange={(changeEvent) => {
              setSeats(changeEvent.target.value);
              // Clear the complaint as soon as the reader edits the value.
              if (fieldError !== null) {
                setFieldError(null);
              }
            }}
            onKeyDown={(keyEvent) => {
              if (keyEvent.key === "Enter") {
                keyEvent.preventDefault();
                void submit();
              }
            }}
          />
        </Field>

        {feedback ? (
          <FeedbackNotice
            feedback={feedback}
            pending={pending}
            onRetry={() => void submit()}
          />
        ) : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            ref={cancelRef}
            variant="outline"
            disabled={pending}
            onClick={requestClose}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={pending || feedback?.settled === true}
            onClick={() => void submit()}
          >
            {pending ? "Adding…" : "Add seats"}
          </Button>
        </div>
      </DialogFrame>
    </>
  );
}

function archiveFeedback(error: unknown): ActionFeedback {
  if (!(error instanceof ApiError)) {
    return { message: "We could not archive this event.", retryable: true };
  }

  if (error.code === "EVENT_HAS_CONFIRMED_BOOKINGS") {
    return {
      message:
        "This event has confirmed bookings, so it cannot be archived. Cancel those bookings first.",
      settled: true,
    };
  }

  if (error.code === "EVENT_ALREADY_STARTED") {
    return {
      message: "This event has already started, so it cannot be archived.",
      settled: true,
    };
  }

  if (error.status === 0) {
    return {
      message:
        "Cannot reach the server. Check your connection and try again.",
      retryable: true,
    };
  }

  if (error.status === 401) {
    return {
      message: "Your session has ended. Sign in again to manage this event.",
      signIn: true,
    };
  }

  if (error.status === 403) {
    return { message: "You do not have access to manage this event." };
  }

  if (error.status === 404) {
    // The row is provably stale, but refreshing it while the dialog is open
    // would unmount the card and the server's answer from under the reader.
    return {
      message: "This event is no longer available.",
      settled: true,
      refresh: true,
    };
  }

  if (error.status >= 500) {
    return { message: "We could not archive this event.", retryable: true };
  }

  return { message: "We could not archive this event." };
}

/**
 * Archive for one event row.
 *
 * Archiving is a soft delete: the event leaves discovery while its code stays
 * reserved and bookings keep their history. The dialog states those facts
 * before confirming and never promises a refund or a cancellation.
 */
export function ArchiveEventButton({
  event,
  onArchived,
}: {
  event: PublicEvent;
  onArchived: () => void;
}): React.JSX.Element {
  const titleId = useId();
  const descriptionId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const guard = useInFlightGuard();
  // A missing event is discovered only on submit; the row must be refreshed,
  // but not before the dialog closes so its message can be read.
  const refreshOnClose = useRef(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<ActionFeedback | null>(null);

  function announceRefresh(): void {
    // The page owns its refresh and already handles its own failures; a
    // rejected refresh must not replace the server's answer in the dialog.
    try {
      onArchived();
    } catch {
      // Nothing useful can be shown for a failed post-success refresh.
    }
  }

  function requestClose(): void {
    if (guard.isBusy()) {
      return;
    }

    const shouldRefresh = refreshOnClose.current;
    refreshOnClose.current = false;
    setOpen(false);

    if (shouldRefresh) {
      announceRefresh();
    }
  }

  function startOpen(): void {
    setFeedback(null);
    setOpen(true);
  }

  async function confirm(): Promise<void> {
    if (feedback?.settled === true) {
      return;
    }

    if (!guard.begin()) {
      return;
    }

    setPending(true);
    setFeedback(null);

    try {
      await api.events.archive(event.id);
    } catch (error) {
      const next = archiveFeedback(error);
      guard.end();
      setPending(false);
      setFeedback(next);

      if (next.refresh) {
        refreshOnClose.current = true;
      }

      return;
    }

    guard.end();
    setPending(false);
    setOpen(false);
    // The archive is already committed, so the dialog closes first and the
    // page refreshes the row behind it.
    announceRefresh();
  }

  return (
    <>
      <Button
        ref={triggerRef}
        variant="outline"
        aria-haspopup="dialog"
        onClick={startOpen}
      >
        Archive
      </Button>

      <DialogFrame
        open={open}
        busy={pending}
        labelledBy={titleId}
        describedBy={descriptionId}
        triggerRef={triggerRef}
        initialFocusRef={keepRef}
        onRequestClose={requestClose}
      >
        <h2
          id={titleId}
          className="font-display text-[clamp(1.5rem,4vw,2rem)] font-black leading-[1.05] tracking-[-0.04em]"
        >
          Archive this event?
        </h2>

        <div
          id={descriptionId}
          className="grid gap-2 text-[14px] leading-relaxed text-muted"
        >
          <p>
            <span className="font-bold text-ink">{event.name}</span> on{" "}
            {formatEventDate(event.startsAt)} will be archived.
          </p>
          <ul className="grid list-disc gap-1 pl-5">
            <li>
              It disappears from discovery, so attendees can no longer find or
              book it.
            </li>
            <li>
              Its event code ({event.eventCode}) stays reserved and cannot be
              reused.
            </li>
            <li>Existing bookings remain in attendees&apos; history.</li>
          </ul>
          <p>
            An event with confirmed bookings cannot be archived. This cannot be
            undone.
          </p>
        </div>

        {feedback ? (
          <FeedbackNotice
            feedback={feedback}
            pending={pending}
            onRetry={() => void confirm()}
          />
        ) : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            ref={keepRef}
            variant="outline"
            disabled={pending}
            onClick={requestClose}
          >
            Keep event
          </Button>
          <Button
            variant="primary"
            disabled={pending || feedback?.settled === true}
            onClick={() => void confirm()}
          >
            {pending ? "Archiving…" : "Archive event"}
          </Button>
        </div>
      </DialogFrame>
    </>
  );
}
