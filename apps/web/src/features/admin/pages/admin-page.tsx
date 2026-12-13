import type * as React from "react";
import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Button,
  Container,
  Field,
  Input,
  StatePanel,
  buttonClasses,
} from "../../../components/ui";
import {
  EMPTY_ADMIN_FILTERS,
  adminCategories,
  filterAdminEvents,
  type AdminFilters,
} from "../admin-filters";
import { AdminEventTable } from "../components/admin-event-table";
import { CreateEventButton } from "../components/event-form";
import { useAdminEvents } from "../use-admin-events";

/**
 * The dashboard's inventory is the upcoming discovery collection, not a full
 * admin catalogue. The page states that boundary instead of implying that
 * archived or past events are missing because of a bug.
 */
const UPCOMING_SCOPE_NOTE =
  "This dashboard reads the upcoming discovery catalogue. Past and archived events are not available here.";

function Metric({
  label,
  value,
}: {
  label: string;
  value: number;
}): React.JSX.Element {
  return (
    <div className="grid gap-1 rounded-card border border-line bg-sand p-[17px]">
      <strong className="font-display text-[clamp(1.7rem,5vw,3rem)] font-black leading-none tracking-[-0.07em]">
        {value}
      </strong>
      <span className="text-[13px] font-bold text-muted">{label}</span>
    </div>
  );
}

/**
 * Admin dashboard for the upcoming catalogue.
 *
 * Metrics and rows are derived from one server response, and every mutation
 * refreshes that response rather than patching local state. A start time that
 * passes while the page is open therefore stays stale until the next reload;
 * pretending otherwise would disagree with the server's eligibility rules.
 */
export function AdminPage(): React.JSX.Element {
  const { status, events, error, reload, refresh } = useAdminEvents();
  const [filters, setFilters] = useState<AdminFilters>(EMPTY_ADMIN_FILTERS);
  const [notice, setNotice] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const visible = useMemo(
    () => filterAdminEvents(events, filters),
    [events, filters],
  );
  const categories = useMemo(() => adminCategories(events), [events]);

  const availableSeats = useMemo(
    () => events.reduce((total, event) => total + event.seatsAvailable, 0),
    [events],
  );
  const soldOut = useMemo(
    () => events.filter((event) => event.seatsAvailable === 0).length,
    [events],
  );

  /**
   * A mutation is not confirmed until the refresh settles. The notice is set
   * first so a failed refresh still explains what the user just did; the hook
   * keeps the previous snapshot when the refresh fails.
   */
  async function afterMutation(message: string): Promise<void> {
    setNotice(message);
    await refresh();
    headingRef.current?.focus();
  }

  async function handleSaved(): Promise<void> {
    await afterMutation("Event saved.");
  }

  async function handleSeatsUpdated(): Promise<void> {
    await afterMutation("Seats added.");
  }

  async function handleArchived(): Promise<void> {
    await afterMutation("Event archived.");
  }

  function updateFilter(field: keyof AdminFilters, value: string): void {
    setFilters((current) => ({ ...current, [field]: value }));
  }

  const resultCount = `${visible.length} upcoming ${
    visible.length === 1 ? "event" : "events"
  }`;

  return (
    <Container className="grid gap-7 py-10 md:py-14">
      <header className="grid gap-3">
        <p className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase leading-none tracking-[0.16em] text-muted">
          <span
            aria-hidden="true"
            className="size-[9px] rounded-full bg-orange"
          />
          Administration
        </p>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-[clamp(2.5rem,7vw,4.5rem)] font-black leading-[0.88] tracking-[-0.06em]"
          >
            Manage events
          </h1>
          <CreateEventButton onSaved={handleSaved} />
        </div>

        <p className="max-w-2xl text-[16px] leading-relaxed text-muted">
          Create events, add seats and archive listings. Every change refreshes
          the catalogue and the totals below.
        </p>

        <p className="max-w-2xl rounded-card border border-dashed border-line bg-paper px-4 py-3 text-[13px] text-muted">
          {UPCOMING_SCOPE_NOTE}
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
        <StatePanel tone="loading" title="Loading the event catalogue" />
      ) : null}

      {status === "error" ? (
        <StatePanel
          tone="error"
          title="We could not load the event catalogue."
          description={
            error ?? "We could not load the event catalogue right now."
          }
          action={
            <Button variant="outline" onClick={reload}>
              Retry
            </Button>
          }
        />
      ) : null}

      {/* A 401 means the cached session is gone; only a document navigation
          re-runs /auth/me and avoids bouncing straight back here. */}
      {status === "session-expired" ? (
        <StatePanel
          tone="error"
          label="Session ended"
          title="Your session has ended."
          description="Sign in again to manage events."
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

      {/* The route guard normally blocks this, but a stale role or a direct
          API call can still surface a 403 and must explain itself. */}
      {status === "forbidden" ? (
        <StatePanel
          tone="error"
          label="Restricted"
          title="Admin access required"
          description="This area is limited to administrators. You can keep browsing events from the home page."
          action={
            <Link
              to="/"
              className={buttonClasses({ variant: "outline" })}
            >
              Explore home
            </Link>
          }
        />
      ) : null}

      {status === "ready" ? (
        <>
          <section
            aria-label="Upcoming event totals"
            className="grid gap-3 sm:grid-cols-3"
          >
            <Metric label="Upcoming events" value={events.length} />
            <Metric label="Available seats" value={availableSeats} />
            <Metric label="Sold out" value={soldOut} />
          </section>

          {events.length === 0 ? (
            <StatePanel
              tone="empty"
              title="No upcoming events"
              description="New events will appear here once they are scheduled."
            />
          ) : (
            <>
              <div className="grid gap-3 rounded-card border border-line bg-paper p-4 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_auto] lg:items-end">
                <Field id="admin-search" label="Search events">
                  <Input
                    id="admin-search"
                    type="search"
                    value={filters.query}
                    placeholder="Event name, code, or venue"
                    autoComplete="off"
                    onChange={(event) =>
                      updateFilter("query", event.target.value)
                    }
                  />
                </Field>

                <Field id="admin-category" label="Category">
                  <select
                    id="admin-category"
                    value={filters.category}
                    onChange={(event) =>
                      updateFilter("category", event.target.value)
                    }
                    className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2 text-[15px] text-ink focus-visible:border-ink"
                  >
                    <option value="">All categories</option>
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </Field>

                <p
                  aria-live="polite"
                  className="text-[13px] font-bold text-muted lg:pb-2"
                >
                  {resultCount}
                </p>
              </div>

              {visible.length === 0 ? (
                <StatePanel
                  tone="empty"
                  title="No events match these filters"
                  description="Try a different name, code or venue, or show every upcoming event again."
                  action={
                    <Button
                      variant="outline"
                      onClick={() => setFilters(EMPTY_ADMIN_FILTERS)}
                    >
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <AdminEventTable
                  events={visible}
                  onSaved={handleSaved}
                  onSeatsUpdated={handleSeatsUpdated}
                  onArchived={handleArchived}
                />
              )}
            </>
          )}
        </>
      ) : null}
    </Container>
  );
}
