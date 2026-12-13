import type * as React from "react";
import type { PublicBookingHistory } from "@app/contracts";
import { Badge } from "../../../components/ui";
import {
  categoryArtwork,
  formatEventDate,
  formatMinorUnits,
  formatPrice,
} from "../../events/event-format";
import { isCancellable, isCancelled } from "../booking-filters";
import { CancelBookingButton } from "./cancel-booking";

/**
 * Perforated booking pass from the reference: art strip, details and stub
 * separated by a dashed cut. The cut is vertical at `md` and horizontal on
 * phones, with cream notches biting into the card edge so the shape reads as a
 * torn ticket rather than a decorated card.
 *
 * No link wraps the event name: history keeps archived events, and an archived
 * event's detail route would dead-end. The card carries the stored prices from
 * the booking, never a current price, because the history contract has none.
 */
export function BookingCard({
  booking,
  now,
  onCancelled,
}: {
  booking: PublicBookingHistory;
  now: number;
  onCancelled: () => void | Promise<void>;
}): React.JSX.Element {
  const cancelled = isCancelled(booking);

  return (
    <article className="overflow-hidden rounded-card border border-line bg-sand md:grid md:grid-cols-[110px_minmax(0,1fr)_auto]">
      {/* Category art is decorative: the real event data stays in the text. */}
      <div className="h-[115px] self-stretch overflow-hidden bg-sand-dark md:h-auto">
        <img
          src={categoryArtwork(booking.event.category)}
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover"
        />
      </div>

      <div className="grid min-w-0 content-start gap-2 p-[17px]">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={cancelled ? "muted" : "success"}>
            {cancelled ? "Cancelled" : "Confirmed"}
          </Badge>
        </div>

        <h2 className="break-words font-display text-[1.5rem] font-black leading-[1.03] tracking-[-0.045em]">
          {booking.event.name}
        </h2>

        <p className="text-[14px] text-muted">
          <span>{booking.event.venue}</span> ·{" "}
          <span>{formatEventDate(booking.event.startsAt)}</span>
        </p>

        <div className="mt-1 grid gap-3 border-t border-dashed border-line pt-3 sm:grid-cols-2">
          <div className="grid gap-1">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              Booking reference
            </span>
            <span className="break-all font-mono text-[12px] leading-snug">
              {booking.id}
            </span>
          </div>

          <div className="grid gap-1">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              Booked
            </span>
            <span className="text-[13px]">
              {formatEventDate(booking.bookedAt)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[15px]">
          <span>
            {booking.tickets} × {formatPrice(booking.unitPriceMinor)}
          </span>
          <span className="text-[12px] font-bold uppercase tracking-[0.08em] text-muted">
            Total
          </span>
          <strong className="text-[18px] leading-none">
            {formatMinorUnits(booking.totalPriceMinor)}
          </strong>
        </div>
      </div>

      <div className="relative grid content-center gap-2 border-t-2 border-dashed border-ink/30 p-[17px] md:border-l-2 md:border-t-0">
        {/* Notches sit on the cut: top-left plus bottom-left when vertical,
            top-right when horizontal. Overflow clipping turns each circle into
            a half-round bite at the card edge. */}
        <span
          aria-hidden="true"
          className="absolute left-[-7px] top-[-7px] size-3.5 rounded-full bg-cream"
        />
        <span
          aria-hidden="true"
          className="absolute right-[-7px] top-[-7px] size-3.5 rounded-full bg-cream md:bottom-[-7px] md:left-[-7px] md:right-auto md:top-auto"
        />

        <p className="font-mono text-[12px] font-bold uppercase tracking-[0.12em]">
          {booking.event.eventCode}
        </p>

        {isCancellable(booking, now) ? (
          <CancelBookingButton booking={booking} onCancelled={onCancelled} />
        ) : null}
      </div>
    </article>
  );
}
