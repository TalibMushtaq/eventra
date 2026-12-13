import type { PublicEvent } from "@app/contracts";
import type * as React from "react";
import { Badge } from "../../../components/ui";
import { formatEventDate, formatPrice } from "../../events/event-format";
import {
  AddSeatsButton,
  ArchiveEventButton,
} from "../components/event-actions";
import { EditEventButton } from "../components/event-form";

/**
 * Shared inventory wording so the table, mobile cards and tests agree on what
 * a row means. Status is text as well as colour because a badge alone would
 * fail for anyone who cannot distinguish the fills.
 */
function RowStatus({
  available,
}: {
  available: number;
}): React.JSX.Element {
  return available > 0 ? (
    <Badge tone="success">On sale</Badge>
  ) : (
    <Badge tone="warning">Sold out</Badge>
  );
}

function RowActions({
  event,
  onSaved,
  onSeatsUpdated,
  onArchived,
}: {
  event: PublicEvent;
  onSaved: (event: PublicEvent) => void;
  onSeatsUpdated: (event: PublicEvent) => void;
  onArchived: () => void;
}): React.JSX.Element {
  return (
    // Every control keeps its own 44px hit area; wrapping only happens when the
    // rail is too narrow, never by shrinking a button.
    <div className="flex flex-wrap items-center gap-2">
      <EditEventButton event={event} onSaved={onSaved} />
      <AddSeatsButton event={event} onUpdated={onSeatsUpdated} />
      <ArchiveEventButton event={event} onArchived={onArchived} />
    </div>
  );
}

function EventIdentity({ event }: { event: PublicEvent }): React.JSX.Element {
  return (
    <div className="grid gap-0.5">
      <span className="font-display text-[15px] font-bold leading-tight tracking-[-0.03em]">
        {event.name}
      </span>
      <span className="font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
        {event.eventCode}
      </span>
      <span className="text-[13px] text-muted">{event.venue}</span>
    </div>
  );
}

/**
 * Admin inventory list.
 *
 * Wide screens get a real table so headers and scope stay meaningful to
 * assistive tech; narrow screens get the same fields as labelled definition
 * rows. Both presentations stay in the DOM because CSS chooses between them
 * and a single row cannot be both the table header and a stacked card.
 */
export function AdminEventTable({
  events,
  onSaved,
  onSeatsUpdated,
  onArchived,
}: {
  events: PublicEvent[];
  onSaved: (event: PublicEvent) => void;
  onSeatsUpdated: (event: PublicEvent) => void;
  onArchived: () => void;
}): React.JSX.Element {
  return (
    <div>
      <div className="hidden overflow-x-auto rounded-card border border-line bg-paper md:block">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <caption className="sr-only">Upcoming events</caption>
          <thead className="bg-ink text-paper">
            <tr>
              <th
                scope="col"
                className="px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-[0.1em]"
              >
                Event
              </th>
              <th
                scope="col"
                className="px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-[0.1em]"
              >
                Category
              </th>
              <th
                scope="col"
                className="px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-[0.1em]"
              >
                Starts
              </th>
              <th
                scope="col"
                className="px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-[0.1em]"
              >
                Price
              </th>
              <th
                scope="col"
                className="px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-[0.1em]"
              >
                Availability
              </th>
              <th
                scope="col"
                className="px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-[0.1em]"
              >
                Status
              </th>
              <th
                scope="col"
                className="px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-[0.1em]"
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr
                key={event.id}
                className="border-t border-line align-top hover:bg-sand/40"
              >
                <th
                  scope="row"
                  className="px-4 py-3 text-left font-normal"
                >
                  <EventIdentity event={event} />
                </th>
                <td className="px-4 py-3 text-[13px] font-bold">
                  {event.category}
                </td>
                <td className="px-4 py-3 text-[13px] text-muted">
                  {formatEventDate(event.startsAt)}
                </td>
                <td className="px-4 py-3 text-[14px] font-bold">
                  {formatPrice(event.ticketPriceMinor)}
                </td>
                <td className="px-4 py-3">
                  <strong className="block text-[14px] leading-tight">
                    {event.seatsAvailable} / {event.capacity}
                  </strong>
                  <span className="text-[11px] text-muted">available</span>
                </td>
                <td className="px-4 py-3">
                  <RowStatus available={event.seatsAvailable} />
                </td>
                <td className="px-4 py-3">
                  <RowActions
                    event={event}
                    onSaved={onSaved}
                    onSeatsUpdated={onSeatsUpdated}
                    onArchived={onArchived}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="grid list-none grid-cols-1 gap-3 p-0 md:hidden">
        {events.map((event) => (
          <li key={event.id}>
            <article className="grid gap-3 rounded-card border border-line bg-paper p-4">
              <EventIdentity event={event} />

              <dl className="grid gap-2 border-t border-dashed border-line pt-3">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[12px] font-bold uppercase tracking-[0.06em] text-muted">
                    Category
                  </dt>
                  <dd className="text-[13px] font-bold">{event.category}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[12px] font-bold uppercase tracking-[0.06em] text-muted">
                    Starts
                  </dt>
                  <dd className="text-right text-[13px] font-bold">
                    {formatEventDate(event.startsAt)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[12px] font-bold uppercase tracking-[0.06em] text-muted">
                    Price
                  </dt>
                  <dd className="text-[14px] font-bold">
                    {formatPrice(event.ticketPriceMinor)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[12px] font-bold uppercase tracking-[0.06em] text-muted">
                    Availability
                  </dt>
                  <dd className="text-[13px]">
                    <strong>
                      {event.seatsAvailable} / {event.capacity}
                    </strong>{" "}
                    <span className="text-[11px] text-muted">available</span>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[12px] font-bold uppercase tracking-[0.06em] text-muted">
                    Status
                  </dt>
                  <dd>
                    <RowStatus available={event.seatsAvailable} />
                  </dd>
                </div>
              </dl>

              <RowActions
                event={event}
                onSaved={onSaved}
                onSeatsUpdated={onSeatsUpdated}
                onArchived={onArchived}
              />
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}
