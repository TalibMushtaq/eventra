import { useEffect, useMemo, useState } from "react";
import type * as React from "react";
import type { PublicEvent } from "@app/contracts";
import { useSearchParams } from "react-router-dom";
import {
  Button,
  Container,
  Field,
  Input,
  SectionHeading,
  StatePanel,
} from "../../../components/ui";
import { ApiError, api } from "../../../lib/api";
import { EventCard } from "../components/event-card";
import {
  CATEGORY_OPTIONS,
  EMPTY_DRAFT,
  buildDiscoveryParams,
  parseDiscoveryParams,
  type DiscoveryDraft,
  type DiscoveryErrors,
} from "../discovery-filters";

type Result =
  | { key: string; attempt: number; status: "ready"; events: PublicEvent[] }
  | { key: string; attempt: number; status: "error"; message: string };

const CATEGORY_CHIPS = [
  { label: "All events", value: "" },
  ...CATEGORY_OPTIONS.map((category) => ({ label: category, value: category })),
];

function messageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return "Cannot reach the server. Check your connection and try again.";
    }

    if (error.status === 401) {
      return "Your session has ended. Sign in again to see what is on.";
    }
  }

  return "We could not load events right now.";
}

/**
 * The URL owns the filters. Form edits stay local until Apply, which pushes a
 * new history entry so Back returns to the previous search.
 */
export function DiscoveryPage(): React.JSX.Element {
  const [params] = useSearchParams();

  return <DiscoveryView params={params} />;
}

function DiscoveryView({
  params,
}: {
  params: URLSearchParams;
}): React.JSX.Element {
  const [, setSearchParams] = useSearchParams();
  const queryKey = params.toString();
  const parsed = useMemo(() => parseDiscoveryParams(params), [params]);
  const [syncedKey, setSyncedKey] = useState(queryKey);
  const [draft, setDraft] = useState<DiscoveryDraft>(parsed.draft);
  const [formErrors, setFormErrors] = useState<DiscoveryErrors>({});
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  // Copy the URL into the controls during render instead of remounting the
  // page, which would drop keyboard focus off the chip that caused the
  // navigation. This is React's documented adjust-state-on-props-change pass.
  if (syncedKey !== queryKey) {
    setSyncedKey(queryKey);
    setDraft(parsed.draft);
    setFormErrors({});
  }

  useEffect(() => {
    let active = true;

    api.events
      .search(parseDiscoveryParams(params).query)
      .then(({ events }) => {
        if (active) {
          setResult({ key: queryKey, attempt, status: "ready", events });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setResult({
            key: queryKey,
            attempt,
            status: "error",
            message: messageFor(error),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [params, queryKey, attempt]);

  // A result only belongs to the current URL and retry attempt; anything else
  // is still loading, which avoids a synchronous setState inside the effect.
  const current =
    result && result.key === queryKey && result.attempt === attempt
      ? result
      : null;
  const status = current?.status ?? "loading";
  const events = current?.status === "ready" ? current.events : [];
  const loadError =
    current?.status === "error" ? current.message : null;

  const errors: DiscoveryErrors = { ...parsed.errors, ...formErrors };

  function applyDraft(next: DiscoveryDraft): void {
    const { params, errors: nextErrors } = buildDiscoveryParams(next);
    setDraft(next);
    setFormErrors(nextErrors);

    // An invalid range must not reach the API, so the URL stays as it was and
    // the field messages explain what to fix.
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSearchParams(params);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    applyDraft(draft);
  }

  function handleClear(): void {
    setDraft(EMPTY_DRAFT);
    setFormErrors({});
    setSearchParams(new URLSearchParams());
  }

  function setField(field: keyof DiscoveryDraft, value: string): void {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  const activeCategory = draft.category.trim().toLowerCase();
  const count = status === "ready" ? events.length : 0;

  return (
    <Container className="grid gap-7 py-10 md:py-14">
      <header className="grid gap-3">
        <p className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase leading-none tracking-[0.16em] text-muted">
          <span aria-hidden="true" className="size-[9px] rounded-full bg-orange" />
          Eventra / Catalogue
        </p>
        <h1 className="max-w-[18ch] font-display text-[clamp(2.5rem,7vw,4.5rem)] uppercase leading-[0.88] tracking-[-0.06em]">
          Discover events
        </h1>
        <p className="max-w-2xl text-[16px] leading-relaxed text-muted">
          Search the upcoming catalogue by name, venue, category, date or price.
          Your filters live in the URL, so a search can be shared or bookmarked.
        </p>
      </header>

      <div className="grid gap-3">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Categories"
        >
          {CATEGORY_CHIPS.map((chip) => {
            const pressed = activeCategory === chip.value.toLowerCase();

            return (
              <button
                key={chip.label}
                type="button"
                aria-pressed={pressed}
                onClick={() => applyDraft({ ...draft, category: chip.value })}
                className={[
                  "min-h-11 rounded-pill border px-[15px] py-2 text-[14px] font-bold",
                  "transition-colors",
                  pressed
                    ? "border-ink bg-ink text-cream"
                    : "border-line text-ink hover:bg-sand/60",
                ].join(" ")}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          aria-label="Event filters"
          className="grid gap-4 rounded-card border border-line bg-paper p-[13px] sm:p-4"
        >
          <Field id="discovery-name" label="Name">
            <Input
              id="discovery-name"
              type="search"
              value={draft.name}
              placeholder="Search by event name"
              autoComplete="off"
              onChange={(event) => setField("name", event.target.value)}
            />
          </Field>

          <div className="grid gap-3 border-t border-dashed border-line pt-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field id="discovery-venue" label="Venue">
              <Input
                id="discovery-venue"
                type="search"
                value={draft.venue}
                placeholder="Venue or city"
                autoComplete="off"
                onChange={(event) => setField("venue", event.target.value)}
              />
            </Field>

            <Field id="discovery-category" label="Category">
              <select
                id="discovery-category"
                value={draft.category}
                onChange={(event) => setField("category", event.target.value)}
                className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2 text-[15px] text-ink focus-visible:border-ink"
              >
                <option value="">All categories</option>
                {draft.category !== "" &&
                !CATEGORY_OPTIONS.some(
                  (category) =>
                    category.toLowerCase() === activeCategory,
                ) ? (
                  // Preserve a category that arrived from the URL with its
                  // original casing instead of blanking the select.
                  <option value={draft.category}>{draft.category}</option>
                ) : null}
                {CATEGORY_OPTIONS.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </Field>

            <Field id="discovery-from" label="From date" error={errors.from}>
              <Input
                id="discovery-from"
                type="date"
                value={draft.from}
                invalid={Boolean(errors.from)}
                aria-describedby={
                  errors.from ? "discovery-from-error" : undefined
                }
                onChange={(event) => setField("from", event.target.value)}
              />
            </Field>

            <Field id="discovery-to" label="To date" error={errors.to}>
              <Input
                id="discovery-to"
                type="date"
                value={draft.to}
                invalid={Boolean(errors.to)}
                aria-describedby={errors.to ? "discovery-to-error" : undefined}
                onChange={(event) => setField("to", event.target.value)}
              />
            </Field>

            <Field
              id="discovery-min-price"
              label="Min price (₹)"
              error={errors.minPrice}
            >
              <Input
                id="discovery-min-price"
                type="number"
                min="0"
                step="0.01"
                value={draft.minPrice}
                placeholder="0"
                invalid={Boolean(errors.minPrice)}
                aria-describedby={
                  errors.minPrice ? "discovery-min-price-error" : undefined
                }
                onChange={(event) => setField("minPrice", event.target.value)}
              />
            </Field>

            <Field
              id="discovery-max-price"
              label="Max price (₹)"
              error={errors.maxPrice}
            >
              <Input
                id="discovery-max-price"
                type="number"
                min="0"
                step="0.01"
                value={draft.maxPrice}
                placeholder="Any"
                invalid={Boolean(errors.maxPrice)}
                aria-describedby={
                  errors.maxPrice ? "discovery-max-price-error" : undefined
                }
                onChange={(event) => setField("maxPrice", event.target.value)}
              />
            </Field>
          </div>

          {/* Actions close the form so the tab and reading order follow the
              fields at every breakpoint instead of jumping back to the top. */}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-dashed border-line pt-4">
            <Button type="submit">Apply</Button>
            <Button type="button" variant="outline" onClick={handleClear}>
              Clear
            </Button>
          </div>
        </form>
      </div>

      <section aria-labelledby="discovery-results-heading" className="grid gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <SectionHeading
            id="discovery-results-heading"
            eyebrow="Upcoming"
            title="Events that match"
          />
          <p
            aria-live="polite"
            className="text-[13px] font-bold text-muted"
          >
            {status === "ready"
              ? `${count} ${count === 1 ? "event" : "events"} found`
              : null}
          </p>
        </div>

        {status === "loading" ? (
          <StatePanel
            tone="loading"
            title="Searching the catalogue"
            description="We are looking for events that match your filters."
          />
        ) : null}

        {status === "error" ? (
          <StatePanel
            tone="error"
            title="We could not load events right now."
            description={loadError ?? "We could not load events right now."}
            action={
              <Button
                variant="outline"
                onClick={() => setAttempt((current) => current + 1)}
              >
                Retry
              </Button>
            }
          />
        ) : null}

        {status === "ready" && events.length === 0 ? (
          <StatePanel
            tone="empty"
            title="Nothing matched these filters."
            description="Try a wider date range, another venue, or clear the filters to see the whole catalogue."
            action={
              <Button variant="outline" onClick={handleClear}>
                Clear filters
              </Button>
            }
          />
        ) : null}

        {status === "ready" && events.length > 0 ? (
          <ul className="grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <li key={event.id} className="h-full">
                <EventCard event={event} />
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </Container>
  );
}
