import type * as React from "react";
import { Link, useParams } from "react-router-dom";
import {
  Badge,
  Button,
  Container,
  StatePanel,
  buttonClasses,
} from "../../../components/ui";
import { EventArtwork } from "../components/event-artwork";
import { EventBookingPanel } from "../components/event-booking-panel";
import { EventGallery } from "../components/event-gallery";
import { formatEventDate, isSoldOut } from "../event-format";
import { useEvent } from "../use-event";
import { useNow } from "../../../lib/use-now";

const BREADCRUMB_CLASS = "font-bold";

/**
 * Breadcrumb shared by every state so the way back to the catalogue does not
 * disappear while the event is loading or unavailable.
 */
function Breadcrumb({ category }: { category?: string }): React.JSX.Element {
  return (
    <nav aria-label="Breadcrumb" className={BREADCRUMB_CLASS}>
      <Link to="/events" className="underline-offset-4 hover:underline">
        Explore events
      </Link>
      {category ? <span> / {category}</span> : null}
    </nav>
  );
}

/**
 * Direct-link event page.
 *
 * The booking panel is first in the DOM so phones see the ticket before the
 * long overview; at `lg` the grid places it in the right rail without changing
 * that reading order. Every state keeps the catalogue link, and the page never
 * fabricates a description, gallery or map link the organiser did not supply.
 */
export function EventDetailPage(): React.JSX.Element {
  const { id } = useParams();
  const { status, event, error, sessionExpired, reload, refresh } =
    useEvent(id);
  const now = useNow();

  if (status === "loading") {
    return (
      <Container className="grid gap-6 py-10 md:py-14">
        <Breadcrumb />
        <StatePanel
          tone="loading"
          title="Loading this event"
          description="Fetching the event details and current availability."
        />
      </Container>
    );
  }

  // A transport or server failure keeps the event id but leaves no record, so
  // it must be checked before the empty-record fallback below.
  if (status === "error") {
    return (
      <Container className="grid gap-6 py-10 md:py-14">
        <Breadcrumb />
        <h1 className="font-display font-black text-[clamp(2.45rem,6vw,4rem)] uppercase leading-[0.95] tracking-[-0.06em]">
          Event unavailable
        </h1>
        <StatePanel
          tone="error"
          title="We could not load this event."
          description={error ?? "We could not load this event right now."}
          action={
            // A 401 cannot be fixed by retrying with the same stale provider;
            // a document navigation re-runs /auth/me and lands on sign-in.
            sessionExpired ? (
              <Link
                to="/login"
                reloadDocument
                className={buttonClasses({ variant: "primary" })}
              >
                Sign in again
              </Link>
            ) : (
              <Button variant="outline" onClick={reload}>
                Retry
              </Button>
            )
          }
        />
      </Container>
    );
  }

  if (status === "not-found" || !event) {
    return (
      <Container className="grid gap-6 py-10 md:py-14">
        <Breadcrumb />
        <h1 className="font-display font-black text-[clamp(2.45rem,6vw,4rem)] uppercase leading-[0.95] tracking-[-0.06em]">
          Event not found
        </h1>
        <StatePanel
          tone="empty"
          title="This event is not available."
          description="It may have been removed or archived by the organiser, or the link may be out of date."
          action={
            <Link
              to="/events"
              className={buttonClasses({ variant: "outline" })}
            >
              Browse upcoming events
            </Link>
          }
        />
      </Container>
    );
  }

  // The API stores an absolute start instant; comparing instants avoids
  // timezone drift between the viewer's clock and the organiser's venue.
  const started = Date.parse(event.startsAt) <= now;
  const soldOut = isSoldOut(event);

  return (
    <Container className="grid gap-6 py-8 md:py-10">
      <Breadcrumb category={event.category} />

      <section
        aria-labelledby="event-title"
        className="rounded-[20px] border border-line bg-sand p-3 sm:p-5 md:p-7"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{event.category}</Badge>
          {/* The closed state wins over sold out: it explains why booking is
              unavailable even when seats remain on paper. */}
          {started ? (
            <Badge tone="muted">Booking closed</Badge>
          ) : soldOut ? (
            <Badge tone="warning">Sold out</Badge>
          ) : null}
        </div>

        <h1
          id="event-title"
          className="mt-4 break-words font-display font-black text-[clamp(2.8rem,7vw,6rem)] uppercase leading-[0.88] tracking-[-0.06em]"
        >
          {event.name}
        </h1>

        <EventArtwork
          event={event}
          priority
          className="mt-4 block h-[clamp(190px,36vw,440px)] w-full rounded-xl object-cover"
        />

        <p className="mt-3">
          <strong>{formatEventDate(event.startsAt)}</strong> · {event.venue}
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,0.85fr)] lg:items-start">
        <aside className="grid gap-4 lg:sticky lg:top-4 lg:col-start-2 lg:row-start-1">
          <EventBookingPanel
            event={event}
            started={started}
            onRefresh={refresh}
          />

          <section
            aria-labelledby="event-venue-heading"
            className="rounded-card border border-line bg-paper p-5"
          >
            <h2
              id="event-venue-heading"
              className="font-display font-black text-[clamp(1.65rem,2.6vw,2.2rem)] leading-none tracking-[-0.04em]"
            >
              Venue
            </h2>
            <p className="mt-3 text-[15px] font-bold">{event.venue}</p>
            <p className="mt-1 text-[14px] text-muted">
              {formatEventDate(event.startsAt)}
            </p>
          </section>
        </aside>

        <div className="grid gap-6 lg:col-start-1 lg:row-start-1">
          <section
            aria-labelledby="event-about-heading"
            className="rounded-card border border-line bg-paper p-5"
          >
            <h2
              id="event-about-heading"
              className="font-display font-black text-[clamp(1.65rem,2.6vw,2.2rem)] leading-none tracking-[-0.04em]"
            >
              About the event
            </h2>
            <p className="mt-3 max-w-[68ch] whitespace-pre-line text-[15px] leading-relaxed text-ink/80">
              {event.description ??
                "The organiser has not added a description for this event yet."}
            </p>
          </section>

          {/* Uploads only: a category fallback would misrepresent the actual
              event, so an empty gallery simply has no section. */}
          {event.galleryImageUrls.length > 0 ? (
            <section
              aria-labelledby="event-gallery-heading"
              className="rounded-card border border-line bg-paper p-5"
            >
              <h2
                id="event-gallery-heading"
                className="font-display font-black text-[clamp(1.65rem,2.6vw,2.2rem)] leading-none tracking-[-0.04em]"
              >
                Gallery
              </h2>
              <div className="mt-4">
                <EventGallery event={event} />
              </div>
            </section>
          ) : null}

          <section
            aria-labelledby="event-information-heading"
            className="rounded-card border border-line bg-paper p-5"
          >
            <h2
              id="event-information-heading"
              className="font-display font-black text-[clamp(1.65rem,2.6vw,2.2rem)] leading-none tracking-[-0.04em]"
            >
              Event information
            </h2>

            <dl className="mt-4 grid gap-0">
              <div className="grid grid-cols-[110px_1fr] gap-3 border-t border-dashed border-line py-3">
                <dt className="font-bold">Venue</dt>
                <dd className="m-0">{event.venue}</dd>
              </div>
              <div className="grid grid-cols-[110px_1fr] gap-3 border-t border-dashed border-line py-3">
                <dt className="font-bold">Starts</dt>
                <dd className="m-0">{formatEventDate(event.startsAt)}</dd>
              </div>
              <div className="grid grid-cols-[110px_1fr] gap-3 border-t border-dashed border-line py-3">
                <dt className="font-bold">Category</dt>
                <dd className="m-0">{event.category}</dd>
              </div>
              <div className="grid grid-cols-[110px_1fr] gap-3 border-t border-dashed border-line py-3">
                <dt className="font-bold">Event code</dt>
                <dd className="m-0 font-mono text-[13px]">{event.eventCode}</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </Container>
  );
}
