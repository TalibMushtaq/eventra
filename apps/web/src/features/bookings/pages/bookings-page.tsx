import { useMemo, useRef, useState } from "react";
import type * as React from "react";
import { Link } from "react-router-dom";
import {
  Button,
  Container,
  StatePanel,
  buttonClasses,
} from "../../../components/ui";
import { useNow } from "../../../lib/use-now";
import {
  BOOKING_FILTERS,
  filterBookings,
  type BookingFilter,
} from "../booking-filters";
import { BookingCard } from "../components/booking-card";
import { useBookings } from "../use-bookings";

const CANCELLED_NOTICE =
  "Booking cancelled. All tickets for that booking have been released.";

/**
 * The signed-in attendee's booking history.
 *
 * The server owns the list, its order and the stored prices; this page only
 * narrows it by start time in the browser. Filters are intentionally local
 * (not in the URL) because the endpoint returns the whole history in one
 * response, so there is no shareable server query behind them.
 */
export function BookingsPage(): React.JSX.Element {
  const { status, bookings, error, reload, refresh } = useBookings();
  const now = useNow();
  const [filter, setFilter] = useState<BookingFilter>("all");
  const [notice, setNotice] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Derive the visible rows instead of mutating the hook's array; the memo
  // also keeps cancellation re-renders from re-filtering for no reason.
  const visible = useMemo(
    () => filterBookings(bookings, filter, now),
    [bookings, filter, now],
  );

  const activeLabel =
    BOOKING_FILTERS.find((option) => option.value === filter)?.label ?? "All";

  async function handleCancelled(): Promise<void> {
    setNotice(CANCELLED_NOTICE);
    // Refreshing keeps the original card until the server confirms, and a
    // failure leaves the previous history visible instead of an empty list.
    await refresh();
    // The cancelled card may be gone after the refresh, so focus the page
    // heading rather than letting it fall back to the document body.
    headingRef.current?.focus();
  }

  return (
    <Container className="grid gap-6 py-10 md:py-14">
      <header className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-[clamp(2.5rem,7vw,4.5rem)] font-black leading-[0.88] tracking-[-0.06em]"
          >
            My bookings
          </h1>
          <Link
            to="/events"
            className={buttonClasses({ variant: "outline" })}
          >
            Explore events
          </Link>
        </div>
        <p className="max-w-2xl text-[16px] leading-relaxed text-muted">
          Every ticket you have booked, at the price you paid.
        </p>
      </header>

      {notice ? (
        <div
          role="status"
          className="rounded-card border border-line bg-olive px-4 py-3 text-[14px] font-bold text-ink"
        >
          {notice}
        </div>
      ) : null}

      {status === "loading" ? (
        <StatePanel tone="loading" title="Loading your bookings" />
      ) : null}

      {status === "error" ? (
        <StatePanel
          tone="error"
          title="We could not load your bookings."
          description={
            error ?? "We could not load your bookings right now."
          }
          action={
            <Button variant="outline" onClick={reload}>
              Retry
            </Button>
          }
        />
      ) : null}

      {/* A 401 cannot be fixed with the same stale provider, so a document
          navigation re-runs /auth/me and returns to a working sign-in. */}
      {status === "session-expired" ? (
        <StatePanel
          tone="error"
          label="Session ended"
          title="Your session has ended."
          description="Sign in again to see your bookings and manage your tickets."
          action={
            <Link
              to="/login"
              reloadDocument
              className={buttonClasses({ variant: "primary" })}
            >
              Sign in again
            </Link>
          }
        />
      ) : null}

      {status === "ready" && bookings.length === 0 ? (
        <StatePanel
          tone="empty"
          title="No bookings yet"
          description="Tickets you book will appear here with the price you paid."
          action={
            <Link
              to="/events"
              className={buttonClasses({ variant: "accent" })}
            >
              Find an event
            </Link>
          }
        />
      ) : null}

      {status === "ready" && bookings.length > 0 ? (
        <>
          <div
            role="group"
            aria-label="Booking filters"
            className="flex flex-wrap gap-2"
          >
            {BOOKING_FILTERS.map((option) => {
              const pressed = filter === option.value;

              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setFilter(option.value)}
                  className={[
                    "min-h-11 rounded-pill border px-[15px] py-2 text-[14px] font-bold",
                    "transition-colors",
                    pressed
                      ? "border-ink bg-ink text-cream"
                      : "border-line text-ink hover:bg-sand/60",
                  ].join(" ")}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <section aria-label="Booking history" className="grid gap-3">
            <p
              aria-live="polite"
              className="text-[13px] font-bold text-muted"
            >
              {visible.length} {visible.length === 1 ? "booking" : "bookings"}
            </p>

            {visible.length === 0 ? (
              <StatePanel
                tone="empty"
                title={`No ${activeLabel.toLowerCase()} bookings`}
                description="Change the filter or show every booking again."
                action={
                  <Button
                    variant="outline"
                    onClick={() => setFilter("all")}
                  >
                    Show all bookings
                  </Button>
                }
              />
            ) : (
              <ul className="grid list-none grid-cols-1 gap-3 p-0">
                {visible.map((booking) => (
                  <li key={booking.id}>
                    <BookingCard
                      booking={booking}
                      now={now}
                      onCancelled={handleCancelled}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </Container>
  );
}
