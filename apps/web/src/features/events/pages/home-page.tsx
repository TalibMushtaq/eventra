import { useRef, useState } from "react";
import type * as React from "react";
import type { PublicEvent } from "@app/contracts";
import { Link } from "react-router-dom";
import {
  Badge,
  Button,
  Container,
  SectionHeading,
  StatePanel,
  buttonClasses,
} from "../../../components/ui";
import { useAuth } from "../../auth/auth-context";
import { EventArtwork } from "../components/event-artwork";
import { EventCard } from "../components/event-card";
import { TicketCard } from "../components/ticket-card";
import {
  categoryArtwork,
  formatEventDate,
  formatPrice,
  isSoldOut,
} from "../event-format";
import { useUpcomingEvents } from "../use-upcoming-events";

// Public category phrases for the motion strip. These describe the catalogue
// scenes, not event records, so the strip can render before (or without) a
// session.
const TICKER_CATEGORIES = [
  "Live music",
  "Theatre",
  "Art & culture",
  "Market",
  "Sport",
];

// Scene tiles deliberately use the supplied category art rather than cover
// images from an event, so the collage is stable for anonymous visitors too.
const SCENES = [
  { label: "Concert", category: "Concert" },
  { label: "Theatre", category: "Theatre" },
  { label: "Art", category: "Art" },
  { label: "Market", category: "Market" },
  { label: "Sport", category: "Sport" },
] as const;

const HERO_FALLBACK_ART = "/images/catalog/live-concert.webp";

function TicketStub({ event }: { event: PublicEvent }): React.JSX.Element {
  return (
    <div className="eventra-rise-delayed w-[min(335px,100%)] -rotate-[5deg] rounded-stub bg-orange p-4 text-ink shadow-[0_12px_34px_rgba(0,0,0,0.45)]">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em]">
          Eventra / Admit one
        </p>
        <strong className="font-mono text-[11px] font-bold uppercase tracking-[0.08em]">
          {formatPrice(event.ticketPriceMinor)}
        </strong>
      </div>

      <p className="mt-2 truncate font-display text-[clamp(1.35rem,3vw,2rem)] leading-none tracking-[-0.06em]">
        {event.eventCode}
      </p>

      <p className="mt-2 text-[12px] font-bold leading-snug">
        {formatEventDate(event.startsAt)}
      </p>
      <p className="text-[12px] font-bold leading-snug">{event.venue}</p>

      <div
        aria-hidden="true"
        className="mt-3 h-[22px] w-full bg-[repeating-linear-gradient(90deg,#23170c_0_2px,transparent_2px_5px,#23170c_5px_9px,transparent_9px_11px,#23170c_11px_12px,transparent_12px_16px)] opacity-80"
      />
    </div>
  );
}

function BrandStub(): React.JSX.Element {
  return (
    <div className="eventra-rise-delayed w-[min(335px,100%)] -rotate-[5deg] rounded-stub bg-orange p-4 text-ink shadow-[0_12px_34px_rgba(0,0,0,0.45)]">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em]">
        Eventra / Admit one
      </p>
      <p className="mt-2 font-display text-[clamp(1.35rem,3vw,2rem)] leading-none tracking-[-0.06em]">
        Find your next night out.
      </p>
      <p className="mt-2 text-[12px] font-bold">
        Live music, theatre, art, markets and sport.
      </p>
      <div
        aria-hidden="true"
        className="mt-3 h-[22px] w-full bg-[repeating-linear-gradient(90deg,#23170c_0_2px,transparent_2px_5px,#23170c_5px_9px,transparent_9px_11px,#23170c_11px_12px,transparent_12px_16px)] opacity-80"
      />
    </div>
  );
}

function Hero({
  firstEvent,
  isAnonymous,
}: {
  firstEvent?: PublicEvent;
  isAnonymous: boolean;
}): React.JSX.Element {
  return (
    <section className="border-b border-ink md:grid md:grid-cols-[1fr_1.04fr]">
      <div className="eventra-rise flex items-center py-12 md:py-20">
        <Container className="flex flex-col items-start gap-6">
          <p className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
            <span
              aria-hidden="true"
              className="size-[9px] rounded-full bg-orange"
            />
            Eventra
          </p>

          <h1 className="max-w-[13ch] font-display text-[clamp(2.75rem,9vw,5rem)] uppercase leading-[0.86] tracking-[-0.06em]">
            Find your next{" "}
            <span className="block text-burnt">night out.</span>
          </h1>

          <p className="max-w-sm text-[17px] leading-relaxed text-muted">
            From late-night sets to opening nights — find something worth
            showing up for.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/events"
              className={buttonClasses({ variant: "primary" })}
            >
              Discover events
              <span aria-hidden="true" className="ml-2">
                ↘
              </span>
            </Link>

            {/* The sign-in promise is only shown once the session check has
                actually failed; during restore it would flash the wrong CTA. */}
            {isAnonymous ? (
              <Link
                to="/login"
                className={buttonClasses({ variant: "accent" })}
              >
                Sign in to see what is on
              </Link>
            ) : null}
          </div>
        </Container>
      </div>

      <div className="relative isolate min-h-[320px] overflow-hidden bg-[#672609] sm:min-h-[420px] md:min-h-[560px]">
        <div className="eventra-rise-delayed absolute inset-0">
          {firstEvent ? (
            <EventArtwork
              event={firstEvent}
              priority
              className="h-full w-full object-cover"
            />
          ) : (
            <img
              src={HERO_FALLBACK_ART}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-cover"
            />
          )}
        </div>

        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#1c1209]/75" />
        <div className="pointer-events-none absolute inset-4 border border-white/35" />

        <div className="absolute inset-x-6 bottom-8 flex items-end md:inset-x-8">
          {firstEvent ? <TicketStub event={firstEvent} /> : <BrandStub />}
        </div>
      </div>
    </section>
  );
}

function CategoryTicker(): React.JSX.Element {
  const [paused, setPaused] = useState(false);

  return (
    <div className="flex items-stretch overflow-hidden border-b border-ink bg-orange">
      <button
        type="button"
        aria-pressed={paused}
        onClick={() => setPaused((current) => !current)}
        className="min-h-12 flex-none border-r border-ink bg-orange px-4 font-bold text-ink"
      >
        {paused ? "Play categories" : "Pause categories"}
      </button>

      {/* Decorative repetition: the pause control carries the accessible
          state, so screen readers do not hear the phrase list twice. */}
      <div className="min-w-0 flex-1 overflow-hidden" aria-hidden="true">
        <div
          data-paused={paused ? "true" : "false"}
          className="eventra-marquee flex w-max items-center py-3 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-ink"
        >
          {[0, 1].map((copy) => (
            <span key={copy} className="flex shrink-0 items-center">
              {TICKER_CATEGORIES.map((category) => (
                <span
                  key={`${copy}-${category}`}
                  className="whitespace-nowrap px-4"
                >
                  {category}
                  <span className="pl-4 text-ink/65">/</span>
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function MosaicTile({
  event,
  lead = false,
}: {
  event: PublicEvent;
  lead?: boolean;
}): React.JSX.Element {
  const soldOut = isSoldOut(event);

  return (
    <article
      className={[
        "group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-paper",
        lead ? "md:col-span-1 md:row-span-2" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <Link
        to={`/events/${event.id}`}
        className="absolute inset-0 z-10 rounded-card focus-visible:outline-offset-4"
        aria-label={`View ${event.name}`}
      />

      <div
        className={[
          "relative overflow-hidden bg-sand",
          lead ? "min-h-[240px] flex-1" : "aspect-[1.6] shrink-0",
        ].join(" ")}
      >
        <EventArtwork
          event={event}
          priority={lead}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <Badge>{event.category}</Badge>
          {soldOut ? <Badge tone="warning">Sold out</Badge> : null}
        </div>
      </div>

      <div
        className={[
          // The lead tile lets the photo absorb the extra height, so its
          // caption stays compact instead of stretching into empty space.
          lead ? "flex flex-col gap-2 p-4 md:p-5" : "flex flex-1 flex-col gap-2 p-3.5",
        ].join(" ")}
      >
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted">
          {formatEventDate(event.startsAt)}
        </p>
        <h3
          className={[
            "font-display leading-[1.02] tracking-[-0.045em]",
            lead
              ? "text-[clamp(1.6rem,3vw,2.6rem)]"
              : "text-[1.15rem]",
          ].join(" ")}
        >
          {event.name}
        </h3>
        <p className="text-[12px] text-muted">{event.venue}</p>

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-dashed border-line pt-3">
          <strong className="text-[18px] leading-none">
            {formatPrice(event.ticketPriceMinor)}
          </strong>
          <span className="text-right text-[11px] font-bold text-muted">
            {soldOut ? "No seats left" : `${event.seatsAvailable} seats left`}
          </span>
        </div>
      </div>
    </article>
  );
}

/** Fills the last mosaic cell when the catalogue has fewer than five events. */
function CatalogueTile(): React.JSX.Element {
  return (
    <Link
      to="/events"
      className="group flex flex-col justify-end gap-2 rounded-card border border-dashed border-ink/30 p-4 transition-colors hover:bg-sand/60"
    >
      <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
        Full catalogue
      </span>
      <span className="flex items-end justify-between gap-2">
        <span className="font-display text-[clamp(1.35rem,3vw,2rem)] leading-none tracking-[-0.06em]">
          See all events
        </span>
        <span aria-hidden="true" className="text-[18px]">
          ↗
        </span>
      </span>
    </Link>
  );
}

function TheNextFive({ events }: { events: PublicEvent[] }): React.JSX.Element {
  const [lead, ...rest] = events;

  return (
    <section
      aria-labelledby="next-five-heading"
      className="border-b border-line py-12 md:py-16"
    >
      <Container>
        <SectionHeading
          id="next-five-heading"
          eyebrow="On soon"
          title="The next five"
          action={
            <Link
              to="/events"
              className={buttonClasses({ variant: "outline", size: "sm" })}
            >
              See all events
              <span aria-hidden="true" className="ml-1">
                ↗
              </span>
            </Link>
          }
        />

        {/* Double-height lead tile, then compact tiles, matching the reference
            mosaic rather than a row of equal cards. The five-slot mosaic needs
            a full set of tiles, so smaller catalogues fall back to plain cards
            and a four-event catalogue gets a catalogue link in the spare cell
            instead of an empty hole. */}
        {events.length >= 4 ? (
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 md:grid-rows-2">
            {lead ? <MosaicTile event={lead} lead /> : null}
            {rest.map((event) => (
              <MosaicTile key={event.id} event={event} />
            ))}
            {events.length < 5 ? <CatalogueTile /> : null}
          </div>
        ) : (
          <ul className="mt-6 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <li key={event.id}>
                <EventCard event={event} />
              </li>
            ))}
          </ul>
        )}
      </Container>
    </section>
  );
}

function Spotlight({ events }: { events: PublicEvent[] }): React.JSX.Element {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const items = events.slice(0, 5);

  function scrollBy(direction: 1 | -1) {
    // Optional-call keeps the control harmless in jsdom, where scrollBy may
    // be missing, and manual-only scrolling means no autoplay timer exists.
    scrollerRef.current?.scrollBy?.({
      left: direction * 360,
      behavior: "smooth",
    });
  }

  return (
    <section
      aria-labelledby="spotlight-heading"
      className="border-b border-line py-12 md:py-16"
    >
      <Container>
        <SectionHeading
          id="spotlight-heading"
          eyebrow="One to watch"
          title="In the spotlight"
          action={
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                aria-label="Previous featured events"
                onClick={() => scrollBy(-1)}
              >
                <span aria-hidden="true">←</span> Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                aria-label="Next featured events"
                onClick={() => scrollBy(1)}
              >
                Next <span aria-hidden="true">→</span>
              </Button>
            </div>
          }
        />

        {items.length > 0 ? (
          <div
            ref={scrollerRef}
            role="region"
            aria-label="Spotlight events"
            className="mt-6 flex snap-x gap-4 overflow-x-auto pb-4"
          >
            {items.map((event) => (
              <TicketCard key={event.id} event={event} />
            ))}
          </div>
        ) : null}
      </Container>
    </section>
  );
}

function PickYourScene(): React.JSX.Element {
  return (
    <section aria-labelledby="scenes-heading" className="py-12 md:py-16">
      <Container>
        <SectionHeading
          id="scenes-heading"
          eyebrow="Browse by mood"
          title="Pick your scene"
        />

        <div className="mt-6 grid auto-rows-[minmax(155px,auto)] grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SCENES.map((scene, index) => (
            <Link
              key={scene.category}
              to={`/events?category=${encodeURIComponent(scene.category)}`}
              className={[
                "group relative isolate flex min-h-[180px] items-end overflow-hidden rounded-card p-4 text-white",
                index === 0 ? "sm:col-span-2 lg:row-span-2 lg:min-h-[320px]" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <img
                src={categoryArtwork(scene.category)}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 -z-10 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
              />
              <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink/90 via-ink/25 to-transparent" />
              <span className="font-display text-[clamp(1.45rem,4vw,2.6rem)] leading-none tracking-[-0.055em]">
                {scene.label}
              </span>
              <span aria-hidden="true" className="ml-auto text-xl">
                ↗
              </span>
            </Link>
          ))}
        </div>
      </Container>
    </section>
  );
}

/**
 * Public homepage: an editorial hero, the category motion strip and the
 * supplied scene collage always render, while the protected catalogue
 * treatments wait for an authenticated session.
 */
export function HomePage(): React.JSX.Element {
  const { status } = useAuth();
  const isAuthenticated = status === "authenticated";
  const isAnonymous = status === "anonymous";
  const {
    status: eventsStatus,
    events,
    error,
    reload,
  } = useUpcomingEvents(isAuthenticated);

  // The hero only echoes the first real event after the catalogue resolves;
  // anonymous and loading states keep the supplied fallback artwork.
  const firstEvent = isAuthenticated ? events[0] : undefined;
  const hasEvents = eventsStatus === "ready" && events.length > 0;

  return (
    <div>
      <Hero firstEvent={firstEvent} isAnonymous={isAnonymous} />
      <CategoryTicker />

      {isAuthenticated ? (
        hasEvents ? (
          <>
            <TheNextFive events={events.slice(0, 5)} />
            <Spotlight events={events.slice(0, 5)} />
          </>
        ) : (
          <section className="border-b border-line py-10 md:py-12">
            <Container>
              {eventsStatus === "error" ? (
                <StatePanel
                  tone="error"
                  title="Events are unavailable right now"
                  description={error ?? "We could not load events right now."}
                  action={
                    <Button variant="accent" onClick={reload}>
                      Retry
                    </Button>
                  }
                />
              ) : eventsStatus === "ready" ? (
                <StatePanel
                  tone="empty"
                  title="No upcoming events yet"
                  description="New nights out will appear here as organizers publish them."
                  action={
                    <Link
                      to="/events"
                      className={buttonClasses({ variant: "accent" })}
                    >
                      Explore events
                    </Link>
                  }
                />
              ) : (
                <StatePanel
                  tone="loading"
                  title="Finding upcoming events"
                  description="Loading the upcoming catalogue."
                />
              )}
            </Container>
          </section>
        )
      ) : null}

      <PickYourScene />
    </div>
  );
}
