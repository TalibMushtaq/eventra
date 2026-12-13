import { useEffect, useId, useRef, useState } from "react";
import type * as React from "react";
import type { PublicBooking, PublicEvent } from "@app/contracts";
import { Link } from "react-router-dom";
import { Button, Input, buttonClasses } from "../../../components/ui";
import { ApiError, api } from "../../../lib/api";
import {
  formatEventDate,
  formatMinorUnits,
  formatPrice,
} from "../event-format";

/* Ink stripes on a sand ticket; the token keeps the motif in the palette. */
const BARCODE_PATTERN =
  "repeating-linear-gradient(90deg, var(--color-ink) 0 2px, transparent 2px 5px, var(--color-ink) 5px 9px, transparent 9px 11px, var(--color-ink) 11px 12px, transparent 12px 16px)";

interface BookingFeedback {
  message: string;
  /** Re-submitting is only offered for failures that did not change inventory. */
  retryable?: boolean;
  link?: { to: string; label: string };
}

/**
 * Parse the string draft instead of coercing on every keystroke, so clearing
 * the field is a visible, blockable state rather than a silent zero.
 */
function parseQuantity(draft: string, seatsAvailable: number): number | null {
  if (!/^\d+$/.test(draft.trim())) {
    return null;
  }

  const quantity = Number(draft);

  return Number.isSafeInteger(quantity) &&
    quantity >= 1 &&
    quantity <= seatsAvailable
    ? quantity
    : null;
}

function quantityErrorFor(draft: string, seatsAvailable: number): string {
  return draft.trim() === ""
    ? "Enter a ticket quantity."
    : `Enter a whole number between 1 and ${seatsAvailable}.`;
}

export function EventBookingPanel({
  event,
  started,
  onRefresh,
}: {
  event: PublicEvent;
  started: boolean;
  onRefresh: () => Promise<PublicEvent | null>;
}): React.JSX.Element {
  const quantityId = useId();
  const quantityErrorId = `${quantityId}-error`;

  const [draft, setDraft] = useState("1");
  // The server can change availability while this panel is open, so keep a
  // local copy that the refresh result can update immediately.
  const [propSeats, setPropSeats] = useState(event.seatsAvailable);
  const [seatsAvailable, setSeatsAvailable] = useState(event.seatsAvailable);
  const [isPending, setIsPending] = useState(false);
  // A started error closes the form before the page's coarse clock ticks.
  const [closed, setClosed] = useState(false);
  // A lost response is the one failure where the booking may already exist, so
  // the form stays closed for the rest of the visit instead of inviting a retry.
  const [outcomeUnknown, setOutcomeUnknown] = useState(false);
  const [feedback, setFeedback] = useState<BookingFeedback | null>(null);
  const [booking, setBooking] = useState<PublicBooking | null>(null);
  // A double click can fire before the disabled render lands; the ref blocks
  // the second submission synchronously.
  const inFlight = useRef(false);
  const confirmationRef = useRef<HTMLElement>(null);
  const hadBooking = useRef(false);

  // The submit button unmounts when the receipt replaces the form, so move
  // focus to the receipt and back to quantity when the receipt is dismissed.
  useEffect(() => {
    if (booking) {
      hadBooking.current = true;
      confirmationRef.current?.focus();
      return;
    }

    if (hadBooking.current) {
      hadBooking.current = false;
      document.getElementById(quantityId)?.focus();
    }
  }, [booking, quantityId]);

  // Adopt availability updates from the page during render, the way the
  // discovery page copies URL state: no effect and no extra commit, and a
  // background refresh still reaches the panel between bookings.
  if (propSeats !== event.seatsAvailable) {
    setPropSeats(event.seatsAvailable);
    setSeatsAvailable(event.seatsAvailable);
  }

  const soldOut = seatsAvailable <= 0;
  const eventClosed = started || closed;
  const formClosed = eventClosed || outcomeUnknown;
  const controlsDisabled = isPending || formClosed || soldOut;
  const quantity = parseQuantity(draft, seatsAvailable);
  const quantityError =
    !controlsDisabled && quantity === null
      ? quantityErrorFor(draft, seatsAvailable)
      : null;
  // Totals stay in BigInt so a large price never loses paise to float math.
  const total =
    quantity === null
      ? "—"
      : formatMinorUnits(BigInt(event.ticketPriceMinor) * BigInt(quantity));

  const availability = eventClosed
    ? "This event has started"
    : soldOut
      ? "Sold out"
      : `${seatsAvailable} ${seatsAvailable === 1 ? "seat" : "seats"} available`;

  function changeDraft(next: string): void {
    setDraft(next);
    setFeedback(null);
  }

  function stepQuantity(delta: number): void {
    const next = Math.min(
      seatsAvailable,
      Math.max(1, (quantity ?? 1) + delta),
    );
    setDraft(String(next));
    setFeedback(null);
  }

  async function refreshQuietly(): Promise<PublicEvent | null> {
    try {
      return await onRefresh();
    } catch {
      // A failed background refresh must not hide the booking confirmation.
      return null;
    }
  }

  async function reportFailure(
    error: unknown,
    requested: number,
  ): Promise<void> {
    if (!(error instanceof ApiError)) {
      setFeedback({
        message: "We could not complete this booking.",
        retryable: true,
      });
      return;
    }

    if (error.status === 0 || error.code === "INVALID_RESPONSE") {
      // The browser saw no usable response, but the server may already have
      // committed the booking. There is no idempotency key to make a retry safe,
      // so send the user to history instead of posting a second booking.
      setOutcomeUnknown(true);
      setFeedback({
        message:
          "We lost the server's response, so this booking may have gone through. Check My Bookings before trying again.",
        link: { to: "/bookings", label: "Check My Bookings" },
      });
      return;
    }

    if (error.status === 401) {
      setFeedback({
        message: "Your session has ended. Sign in again to finish this booking.",
        link: { to: "/login", label: "Sign in" },
      });
      return;
    }

    if (error.status === 404) {
      setFeedback({
        message: "This event is no longer available.",
        link: { to: "/events", label: "Browse events" },
      });
      return;
    }

    if (error.code === "EVENT_ALREADY_STARTED") {
      setClosed(true);
      setFeedback({
        message:
          "This event has already started, so tickets are no longer on sale.",
      });
      const refreshed = await refreshQuietly();
      if (refreshed) {
        setSeatsAvailable(refreshed.seatsAvailable);
      }
      return;
    }

    if (error.code === "INSUFFICIENT_SEATS") {
      setFeedback({
        message:
          "Those seats were taken while you were booking. Availability has been refreshed — choose a smaller quantity.",
      });
      const refreshed = await refreshQuietly();
      if (refreshed) {
        setSeatsAvailable(refreshed.seatsAvailable);
        // Clamp to what is actually left; one ticket stays selected when the
        // event sold out so the field never holds a stale large number.
        const capped = Math.min(requested, refreshed.seatsAvailable);
        setDraft(String(Math.max(1, capped)));
      }
      return;
    }

    if (error.code === "VALIDATION_ERROR") {
      setFeedback({ message: error.message });
      return;
    }

    setFeedback({
      message: "We could not complete this booking.",
      retryable: true,
    });
  }

  async function attempt(tickets: number): Promise<void> {
    if (inFlight.current) {
      return;
    }

    inFlight.current = true;
    setIsPending(true);
    setFeedback(null);

    try {
      const { booking: confirmed } = await api.events.book(event.id, {
        tickets,
      });

      // Only the server's confirmed booking is shown; the preview total above
      // is never presented as a receipt.
      setBooking(confirmed);
      setDraft("1");

      // Refresh availability behind the confirmation instead of replacing it.
      const refreshed = await refreshQuietly();
      if (refreshed) {
        setSeatsAvailable(refreshed.seatsAvailable);
      }
    } catch (error) {
      await reportFailure(error, tickets);
    } finally {
      inFlight.current = false;
      setIsPending(false);
    }
  }

  function handleSubmit(submitEvent: React.FormEvent<HTMLFormElement>): void {
    submitEvent.preventDefault();

    if (controlsDisabled || quantity === null || inFlight.current) {
      return;
    }

    void attempt(quantity);
  }

  function retry(): void {
    if (controlsDisabled || quantity === null || inFlight.current) {
      return;
    }

    void attempt(quantity);
  }

  function bookMore(): void {
    setBooking(null);
    setFeedback(null);
    setDraft("1");
  }

  if (booking) {
    return (
      <article className="overflow-hidden rounded-[22px] border border-line bg-sand text-ink">
        <section
          ref={confirmationRef}
          tabIndex={-1}
          role="status"
          aria-live="polite"
          className="grid gap-4 p-5 focus-visible:outline-offset-0"
        >
          <h2 className="font-display font-black text-[1.6rem] leading-none tracking-[-0.045em]">
            Booking confirmed
          </h2>

          <div className="grid gap-1 rounded-lg border border-dashed border-line bg-paper p-3">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              Booking reference
            </p>
            <p className="break-all font-mono text-[12px]">{booking.id}</p>
          </div>

          <div className="grid gap-1">
            <p className="font-display font-black text-[1.3rem] leading-tight tracking-[-0.04em]">
              {event.name}
            </p>
            <p className="text-[13px] font-bold">
              {formatEventDate(event.startsAt)}
            </p>
            <p className="text-[13px] text-muted">{event.venue}</p>
          </div>

          <dl className="grid gap-2 rounded-lg border-t border-dashed border-ink/40 bg-paper/60 p-3 text-[13px]">
            <div className="flex items-center justify-between gap-3">
              <dt className="font-bold">Tickets</dt>
              <dd>{booking.tickets}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="font-bold">Price per ticket</dt>
              <dd>{formatPrice(booking.unitPriceMinor)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 font-bold">
              <dt>Total paid</dt>
              {/* Exact decimal string from the server, never recomputed here. */}
              <dd>{formatMinorUnits(booking.totalPriceMinor)}</dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/bookings"
              className={buttonClasses({ variant: "primary" })}
            >
              View my bookings
            </Link>
            <Button variant="outline" onClick={bookMore}>
              Book more tickets
            </Button>
          </div>
        </section>
      </article>
    );
  }

  const submitLabel = isPending
    ? "Booking…"
    : outcomeUnknown
      ? "Booking status unknown"
      : formClosed
        ? "Booking closed"
        : soldOut
          ? "Sold out"
          : "Book tickets ↗";

  return (
    <article
      aria-busy={isPending}
      className="overflow-hidden rounded-[22px] border border-line bg-sand text-ink"
    >
      <form onSubmit={handleSubmit} className="grid">
        <div className="grid gap-3 p-5">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
            General admission / {event.eventCode}
          </p>

          <div className="flex flex-wrap items-end justify-between gap-2">
            <p className="font-display font-black text-[clamp(2rem,2.6vw,2.6rem)] leading-none tracking-[-0.045em]">
              {formatPrice(event.ticketPriceMinor)}
            </p>
            <p className="text-[12px] font-bold text-muted">per ticket</p>
          </div>

          <p className="text-[13px] font-bold text-muted">{availability}</p>

          <div
            aria-hidden="true"
            className="h-[22px] w-full rounded-sm opacity-80"
            style={{ backgroundImage: BARCODE_PATTERN }}
          />
        </div>

        <div className="px-5 pb-4">
          <div className="flex items-center justify-between gap-3 rounded-lg border-t border-dashed border-ink bg-paper/60 px-3 py-2.5 font-bold">
            <span>Total</span>
            <output
              aria-live="polite"
              className="font-display font-black text-[1.15rem] leading-none"
            >
              {total}
            </output>
          </div>
        </div>

        {feedback ? (
          <div
            role="alert"
            className="mx-5 mb-4 grid gap-2 rounded-lg border border-burnt/50 bg-paper p-3 text-[13px] text-burnt"
          >
            <p>{feedback.message}</p>
            {feedback.link ? (
              <Link
                to={feedback.link.to}
                // A stale provider would bounce straight back from /login, so
                // the session error forces a fresh document and /auth/me.
                reloadDocument={feedback.link.to === "/login"}
                className="w-fit font-bold text-ink underline decoration-2 underline-offset-2"
              >
                {feedback.link.label}
              </Link>
            ) : null}
            {feedback.retryable ? (
              <Button
                variant="outline"
                onClick={retry}
                className="w-fit text-ink"
              >
                Try again
              </Button>
            ) : null}
          </div>
        ) : null}

        <footer className="grid gap-3 bg-orange p-4 text-ink">
          <div className="grid gap-1.5">
            <label
              htmlFor={quantityId}
              className="text-[13px] font-bold text-ink"
            >
              Ticket quantity
            </label>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="Decrease tickets"
                className="size-11 shrink-0 px-0 text-[18px]"
                onClick={() => stepQuantity(-1)}
                disabled={
                  controlsDisabled || quantity === null || quantity <= 1
                }
              >
                −
              </Button>
              <Input
                id={quantityId}
                type="number"
                inputMode="numeric"
                min={1}
                max={seatsAvailable}
                step={1}
                value={draft}
                onChange={(changeEvent) => changeDraft(changeEvent.target.value)}
                disabled={controlsDisabled}
                invalid={Boolean(quantityError)}
                aria-describedby={quantityError ? quantityErrorId : undefined}
                className="min-h-11 min-w-0 flex-1 text-center font-mono"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="Increase tickets"
                className="size-11 shrink-0 px-0 text-[18px]"
                onClick={() => stepQuantity(1)}
                disabled={
                  controlsDisabled ||
                  quantity === null ||
                  quantity >= seatsAvailable
                }
              >
                +
              </Button>
            </div>
            {quantityError ? (
              <p
                id={quantityErrorId}
                role="alert"
                className="w-fit rounded-md bg-paper px-2 py-1 text-[12px] font-bold text-burnt"
              >
                {quantityError}
              </p>
            ) : null}
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={
              isPending || formClosed || soldOut || quantity === null
            }
          >
            {submitLabel}
          </Button>
        </footer>
      </form>
    </article>
  );
}
