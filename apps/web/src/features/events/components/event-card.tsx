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
 * Discovery card. The whole card is one stretched link, so there is a single
 * tab stop and no nested interactive controls to trap keyboard users.
 */
export function EventCard({
  event,
  className,
}: {
  event: PublicEvent;
  className?: string;
}): React.JSX.Element {
  const soldOut = isSoldOut(event);

  return (
    <article
      className={[
        "group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-paper",
        "transition-transform duration-200 focus-within:-translate-y-0.5 hover:-translate-y-0.5",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <Link
        to={`/events/${event.id}`}
        className="absolute inset-0 z-10 rounded-card focus-visible:outline-offset-4"
        aria-label={`View ${event.name}`}
      />

      <div className="relative aspect-[1.67] overflow-hidden bg-sand">
        <EventArtwork
          event={event}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <Badge>{event.category}</Badge>
          {soldOut ? <Badge tone="warning">Sold out</Badge> : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
          {formatEventDate(event.startsAt)}
        </p>
        <h3 className="font-display text-[1.28rem] leading-[1.03] tracking-[-0.04em]">
          {event.name}
        </h3>
        <p className="text-[13px] text-muted">{event.venue}</p>

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-dashed border-line pt-3">
          <strong className="text-[19px] leading-none">
            {formatPrice(event.ticketPriceMinor)}
          </strong>
          <span className="text-[12px] font-bold text-muted">
            {soldOut ? "No seats left" : `${event.seatsAvailable} seats left`}
          </span>
        </div>
      </div>
    </article>
  );
}
