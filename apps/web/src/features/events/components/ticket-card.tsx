import type { PublicEvent } from "@app/contracts";
import type * as React from "react";
import { Link } from "react-router-dom";
import { Badge } from "../../../components/ui";
import {
  formatEventDate,
  formatPrice,
  isSoldOut,
} from "../event-format";
import { EventArtwork } from "./event-artwork";

/**
 * Perforated ticket card used by the homepage spotlight. The two cream
 * notches sit on the dashed cut so the shape reads as a torn stub rather than
 * a generic rounded card.
 */
export function TicketCard({
  event,
}: {
  event: PublicEvent;
}): React.JSX.Element {
  const soldOut = isSoldOut(event);

  return (
    <article className="group relative w-[300px] shrink-0 snap-start overflow-hidden rounded-stub border border-line bg-paper shadow-[0_10px_28px_rgba(25,24,21,0.08)] sm:w-[340px]">
      <Link
        to={`/events/${event.id}`}
        className="absolute inset-0 z-10 rounded-stub focus-visible:outline-offset-4"
        aria-label={`View ${event.name}`}
      />

      <div className="relative aspect-[16/9] overflow-hidden bg-sand">
        <EventArtwork
          event={event}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <Badge>{event.category}</Badge>
          {soldOut ? <Badge tone="warning">Sold out</Badge> : null}
        </div>
      </div>

      <div className="grid gap-1.5 px-4 py-3">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
          {event.eventCode} · {formatEventDate(event.startsAt)}
        </p>
        <h3 className="font-display text-[1.35rem] leading-[1.02] tracking-[-0.045em]">
          {event.name}
        </h3>
        <p className="text-[12px] text-muted">{event.venue}</p>
      </div>

      {/* Dashed cut with notches on both edges. */}
      <div className="relative h-0 border-t border-dashed border-ink/35">
        <span className="absolute -left-3 -top-3 size-6 rounded-full bg-cream" />
        <span className="absolute -right-3 -top-3 size-6 rounded-full bg-cream" />
      </div>

      <div className="flex items-center justify-between gap-3 bg-orange px-4 py-3 text-ink">
        <strong className="text-[18px] leading-none">
          {formatPrice(event.ticketPriceMinor)}
        </strong>
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em]">
          {soldOut ? "Sold out" : `${event.seatsAvailable} left`}
        </span>
      </div>
    </article>
  );
}
