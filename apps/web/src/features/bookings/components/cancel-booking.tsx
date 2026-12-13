import { useEffect, useId, useRef, useState } from "react";
import type * as React from "react";
import type { PublicBookingHistory } from "@app/contracts";
import { Link } from "react-router-dom";
import { Button } from "../../../components/ui";
import { ApiError, api } from "../../../lib/api";
import { formatEventDate } from "../../events/event-format";

/**
 * One cancellation failure, already reduced to what the dialog can render.
 *
 * `settled` marks a response that proves the booking can never be cancelled
 * from this screen (already cancelled, or its event started), so the confirm
 * action is disabled instead of inviting a pointless retry. `refresh` asks the
 * page to re-read history because the local copy is provably stale.
 */
interface CancelFeedback {
  message: string;
  retryable?: boolean;
  signIn?: boolean;
  settled?: boolean;
  refresh?: boolean;
}

function feedbackFor(error: unknown): CancelFeedback {
  if (!(error instanceof ApiError)) {
    return { message: "We could not cancel this booking.", retryable: true };
  }

  if (error.code === "BOOKING_ALREADY_CANCELLED") {
    return {
      message: "This booking has already been cancelled.",
      settled: true,
      refresh: true,
    };
  }

  if (error.code === "EVENT_ALREADY_STARTED") {
    return {
      message:
        "This event has already started, so this booking can no longer be cancelled.",
      settled: true,
      refresh: true,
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
      message:
        "Your session has ended. Sign in again to manage this booking.",
      signIn: true,
    };
  }

  if (error.status === 403) {
    return { message: "You do not have access to this booking." };
  }

  if (error.status === 404) {
    return { message: "This booking is no longer available.", refresh: true };
  }

  if (error.status >= 500) {
    return { message: "We could not cancel this booking.", retryable: true };
  }

  return { message: "We could not cancel this booking." };
}

/**
 * Confirm-then-cancel for one booking in the history list.
 *
 * The trigger and the dialog are siblings so the trigger stays mounted while
 * the dialog is open; closing can therefore return focus to the exact button
 * the reader opened. Cancellation is server-authoritative: the stored prices
 * and status are never edited here, and the page refreshes history from the
 * API after the response instead.
 */
export function CancelBookingButton({
  booking,
  onCancelled,
}: {
  booking: PublicBookingHistory;
  onCancelled: () => void | Promise<void>;
}): React.JSX.Element {
  const titleId = useId();
  const descriptionId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  // A double click can fire before the disabled render lands; the ref blocks
  // the second submission synchronously.
  const inFlight = useRef(false);
  const wasOpen = useRef(false);
  // A settled error means the page should re-read history, but doing that while
  // the dialog is open unmounts the card (and the server's answer) from under
  // the reader. The refresh is deferred until the dialog closes.
  const refreshOnClose = useRef(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<CancelFeedback | null>(null);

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
      keepRef.current?.focus();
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
  }, [open]);

  // The modal layer stops interaction, but the page behind can still scroll on
  // touch and trackpad gestures; lock it while the confirmation is open.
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

  function requestClose(): void {
    // While the cancellation is in flight the response must still be able to
    // report its outcome, so close requests are ignored until it settles.
    if (inFlight.current) {
      return;
    }

    if (refreshOnClose.current) {
      refreshOnClose.current = false;
      announceRefresh();
    }

    setOpen(false);
  }

  function announceRefresh(): void {
    // The page owns the refresh and already handles its own failures; a
    // rejected refresh must not replace the server's answer in the dialog.
    void Promise.resolve(onCancelled()).catch(() => undefined);
  }

  async function confirm(): Promise<void> {
    if (inFlight.current) {
      return;
    }

    inFlight.current = true;
    setPending(true);
    setFeedback(null);

    try {
      await api.bookings.cancel(booking.id);
    } catch (error) {
      const next = feedbackFor(error);
      inFlight.current = false;
      setPending(false);
      setFeedback(next);

      if (next.refresh) {
        refreshOnClose.current = true;
      }

      return;
    }

    inFlight.current = false;
    setPending(false);
    setOpen(false);

    try {
      // The cancellation is already committed, so the dialog closes first and
      // the page refreshes history behind it.
      await onCancelled();
    } catch {
      // Nothing useful can be shown for a failed post-success refresh; the
      // page's own next read remains the source of truth.
    }
  }

  return (
    <>
      <Button
        ref={triggerRef}
        variant="outline"
        aria-haspopup="dialog"
        onClick={() => {
          setFeedback(null);
          setOpen(true);
        }}
      >
        {booking.tickets === 1 ? "Cancel ticket" : "Cancel booking"}
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={open ? titleId : undefined}
        aria-describedby={open ? descriptionId : undefined}
        aria-busy={pending}
        onCancel={(event) => {
          // Own the close path so React state, not the browser default,
          // decides whether the dialog disappears.
          event.preventDefault();
          requestClose();
        }}
        onClick={(event) => {
          // A click on the dialog itself is a backdrop click; the panel stops
          // propagation so interacting with its controls is safe.
          if (event.target === dialogRef.current) {
            requestClose();
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            // Native cancel is handled separately; this keeps focus order and
            // state in step where the cancel event is unavailable.
            event.preventDefault();
            requestClose();
            return;
          }

          // A native modal makes the page inert but still lets Tab reach the
          // browser chrome. Wrapping at the ends keeps focus on the two
          // decisions instead.
          if (event.key === "Tab" && dialogRef.current) {
            const focusable = Array.from(
              dialogRef.current.querySelectorAll<HTMLElement>(
                "button:not([disabled]), a[href]",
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
        }}
        className="m-auto w-[min(520px,calc(100%_-_26px))] max-w-none border-0 bg-transparent p-0 text-ink backdrop:bg-ink/80"
      >
        {open ? (
          <div
            className="grid gap-4 rounded-card border border-line bg-paper p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <h2
              id={titleId}
              className="font-display text-[clamp(1.5rem,4vw,2rem)] font-black leading-[1.05] tracking-[-0.04em]"
            >
              Cancel this booking?
            </h2>

            <p
              id={descriptionId}
              className="text-[14px] leading-relaxed text-muted"
            >
              <span className="font-bold text-ink">{booking.event.name}</span>{" "}
              on {formatEventDate(booking.event.startsAt)}.{" "}
              <strong className="text-ink">
                All {booking.tickets}{" "}
                {booking.tickets === 1 ? "ticket" : "tickets"}
              </strong>{" "}
              for this booking will be cancelled and released back to the
              event. This cannot be undone.
            </p>

            {feedback ? (
              <div
                role="alert"
                className="grid gap-2 rounded-lg border border-burnt/50 bg-paper p-3 text-[13px] text-burnt"
              >
                <p>{feedback.message}</p>
                {feedback.signIn ? (
                  <Link
                    to="/login"
                    // A stale auth provider would bounce straight back from
                    // /login, so the session error forces a fresh document.
                    // A full document navigation also has nothing to discover.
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
                    onClick={() => void confirm()}
                  >
                    Try again
                  </Button>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                ref={keepRef}
                variant="outline"
                disabled={pending}
                onClick={requestClose}
              >
                Keep booking
              </Button>
              <Button
                variant="primary"
                disabled={pending || feedback?.settled === true}
                onClick={() => void confirm()}
              >
                {pending ? "Cancelling…" : "Cancel booking"}
              </Button>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
