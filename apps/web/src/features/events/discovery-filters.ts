import { POSTGRES_INTEGER_MAX } from "@app/contracts";
import type { SearchEventsQuery } from "@app/contracts";

/**
 * Discovery filters bridge the URL, the filter form and the search API.
 *
 * The URL is the source of truth, so both directions live here: parsing a
 * query string into the form's draft and building a query string back from it.
 * Keeping the conversion in one module means the page cannot disagree with the
 * backend about date boundaries or minor units.
 */

export type DiscoveryDraft = {
  name: string;
  venue: string;
  category: string;
  /** Calendar date (`YYYY-MM-DD`) or blank. */
  from: string;
  /** Inclusive calendar end date (`YYYY-MM-DD`) or blank. */
  to: string;
  /** Rupees with optional paise, exactly as typed. */
  minPrice: string;
  maxPrice: string;
};

export type DiscoveryFilters = {
  draft: DiscoveryDraft;
  query: SearchEventsQuery;
};

/**
 * Errors are keyed by the form field they belong to so the matching control
 * can be marked `aria-invalid` and receive the message.
 */
export type DiscoveryErrorField = "from" | "to" | "minPrice" | "maxPrice";
export type DiscoveryErrors = Partial<Record<DiscoveryErrorField, string>>;

export type ParsedDiscoveryParams = DiscoveryFilters & {
  errors: DiscoveryErrors;
};

export type BuiltDiscoveryParams = {
  params: URLSearchParams;
  query: SearchEventsQuery;
  errors: DiscoveryErrors;
};

/** Categories are a display convenience, not an API enum. */
export const CATEGORY_OPTIONS = [
  "Concert",
  "Theatre",
  "Art",
  "Market",
  "Sport",
  "Conference",
] as const;

export const EMPTY_DRAFT: DiscoveryDraft = Object.freeze({
  name: "",
  venue: "",
  category: "",
  from: "",
  to: "",
  minPrice: "",
  maxPrice: "",
});

const DATE_ERROR = "Enter a valid date.";
const DATE_ORDER_ERROR = "The end date must be after the start date.";
const PRICE_ERROR = "Enter a valid price in rupees (0 or more).";
const PRICE_ORDER_ERROR = "Minimum price must be at most the maximum.";

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
// Rupees only: no signs, exponents or thousands separators, so a typo is a
// validation error instead of being silently reinterpreted.
const RUPEE_AMOUNT = /^\d+(?:\.\d+)?$/;
const MINOR_UNITS = /^\d+$/;

interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

interface ResolvedFilters {
  name?: string;
  venue?: string;
  category?: string;
  from?: { calendar: string; iso: string };
  to?: { calendar: string; iso: string };
  minPriceMinor?: number;
  maxPriceMinor?: number;
  errors: DiscoveryErrors;
}

/**
 * Parse a strict calendar date. The round-trip through `Date` is what rejects
 * rolled-over values such as `2026-02-31`; `setFullYear` avoids the two-digit
 * year remapping in the `Date` constructor.
 */
function parseCalendarDate(value: string): CalendarDate | null {
  const match = CALENDAR_DATE.exec(value);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(2000, 0, 1);
  probe.setFullYear(year, month - 1, day);
  probe.setHours(0, 0, 0, 0);

  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * Local midnight of the chosen day. `dayOffset` makes the inclusive calendar
 * end date exclusive for the API without shifting the user's own timezone.
 */
function localMidnightIso(date: CalendarDate, dayOffset = 0): string {
  const instant = new Date(2000, 0, 1);
  instant.setFullYear(date.year, date.month - 1, date.day + dayOffset);
  instant.setHours(0, 0, 0, 0);

  return instant.toISOString();
}

function calendarKey(date: CalendarDate): number {
  return date.year * 10_000 + date.month * 100 + date.day;
}

/**
 * Blank means "no filter", a number is usable, and `null` means the text is
 * not an amount we can send. Decimal rupees are rounded to the nearest paise,
 * matching the form's two-decimal precision.
 */
function parseRupees(value: string): number | undefined | null {
  const trimmed = value.trim();

  if (trimmed === "") {
    return undefined;
  }

  if (!RUPEE_AMOUNT.test(trimmed)) {
    return null;
  }

  const minor = Math.round(Number(trimmed) * 100);

  if (!Number.isSafeInteger(minor) || minor > POSTGRES_INTEGER_MAX) {
    return null;
  }

  return minor;
}

function rupeesFromMinor(minor: number): string {
  // Minor units within the INTEGER ceiling divide exactly in a double, and
  // this keeps "25050" as "250.5" instead of forcing two decimals.
  return String(minor / 100);
}

function resolveFilters(draft: DiscoveryDraft): ResolvedFilters {
  const errors: DiscoveryErrors = {};
  const resolved: ResolvedFilters = { errors };

  const name = draft.name.trim();
  if (name !== "") {
    resolved.name = name;
  }

  const venue = draft.venue.trim();
  if (venue !== "") {
    resolved.venue = venue;
  }

  // Casing is the user's own display text; the API compares case-insensitively.
  const category = draft.category.trim();
  if (category !== "") {
    resolved.category = category;
  }

  const fromText = draft.from.trim();
  const from = fromText === "" ? undefined : parseCalendarDate(fromText);
  if (fromText !== "" && !from) {
    errors.from = DATE_ERROR;
  }

  const toText = draft.to.trim();
  const to = toText === "" ? undefined : parseCalendarDate(toText);
  if (toText !== "" && !to) {
    errors.to = DATE_ERROR;
  }

  if (from && to) {
    if (calendarKey(from) >= calendarKey(to)) {
      // A same-day window is empty too, so the pair is dropped rather than
      // applying half of a contradictory range.
      errors.to = DATE_ORDER_ERROR;
    } else {
      resolved.from = { calendar: fromText, iso: localMidnightIso(from) };
      resolved.to = {
        calendar: toText,
        iso: localMidnightIso(to, 1),
      };
    }
  } else {
    // One invalid or blank end must not stop the other valid end applying.
    if (from) {
      resolved.from = { calendar: fromText, iso: localMidnightIso(from) };
    }

    if (to) {
      resolved.to = { calendar: toText, iso: localMidnightIso(to, 1) };
    }
  }

  const minPriceMinor = parseRupees(draft.minPrice);
  if (minPriceMinor === null) {
    errors.minPrice = PRICE_ERROR;
  }

  const maxPriceMinor = parseRupees(draft.maxPrice);
  if (maxPriceMinor === null) {
    errors.maxPrice = PRICE_ERROR;
  }

  if (typeof minPriceMinor === "number" && typeof maxPriceMinor === "number") {
    if (minPriceMinor <= maxPriceMinor) {
      resolved.minPriceMinor = minPriceMinor;
      resolved.maxPriceMinor = maxPriceMinor;
    } else {
      errors.maxPrice = PRICE_ORDER_ERROR;
    }
  } else {
    if (typeof minPriceMinor === "number") {
      resolved.minPriceMinor = minPriceMinor;
    }

    if (typeof maxPriceMinor === "number") {
      resolved.maxPriceMinor = maxPriceMinor;
    }
  }

  return resolved;
}

/** Only resolved fields reach the API, so an invalid control filters nothing. */
function toQuery(resolved: ResolvedFilters): SearchEventsQuery {
  const query: SearchEventsQuery = {};

  if (resolved.name !== undefined) {
    query.name = resolved.name;
  }

  if (resolved.venue !== undefined) {
    query.venue = resolved.venue;
  }

  if (resolved.category !== undefined) {
    query.category = resolved.category;
  }

  if (resolved.from !== undefined) {
    query.from = resolved.from.iso;
  }

  if (resolved.to !== undefined) {
    query.to = resolved.to.iso;
  }

  if (resolved.minPriceMinor !== undefined) {
    query.minPriceMinor = resolved.minPriceMinor;
  }

  if (resolved.maxPriceMinor !== undefined) {
    query.maxPriceMinor = resolved.maxPriceMinor;
  }

  return query;
}

/**
 * Mirrors `SEARCH_FIELDS` in the API client: a fixed order keeps shared URLs
 * and retries stable, and blank values are omitted rather than serialized.
 */
function toParams(resolved: ResolvedFilters): URLSearchParams {
  const params = new URLSearchParams();

  if (resolved.name !== undefined) {
    params.set("name", resolved.name);
  }

  if (resolved.venue !== undefined) {
    params.set("venue", resolved.venue);
  }

  if (resolved.category !== undefined) {
    params.set("category", resolved.category);
  }

  // The URL keeps calendar dates so reopening it shows the user's own days.
  if (resolved.from !== undefined) {
    params.set("from", resolved.from.calendar);
  }

  if (resolved.to !== undefined) {
    params.set("to", resolved.to.calendar);
  }

  if (resolved.minPriceMinor !== undefined) {
    params.set("minPriceMinor", String(resolved.minPriceMinor));
  }

  if (resolved.maxPriceMinor !== undefined) {
    params.set("maxPriceMinor", String(resolved.maxPriceMinor));
  }

  return params;
}

/**
 * URL prices are stored in paise. A valid value is shown back in rupees; any
 * other text is flagged and left blank so a fractional paise value cannot be
 * silently reinterpreted as a much larger rupee amount.
 */
function readMinorParam(
  value: string | null,
  field: DiscoveryErrorField,
  errors: DiscoveryErrors,
): string {
  const trimmed = value?.trim() ?? "";

  if (trimmed === "") {
    return "";
  }

  const minor = Number(trimmed);

  if (
    !MINOR_UNITS.test(trimmed) ||
    !Number.isSafeInteger(minor) ||
    minor > POSTGRES_INTEGER_MAX
  ) {
    errors[field] = PRICE_ERROR;
    return "";
  }

  return rupeesFromMinor(minor);
}

export function parseDiscoveryParams(
  params: URLSearchParams,
): ParsedDiscoveryParams {
  const errors: DiscoveryErrors = {};
  const draft: DiscoveryDraft = {
    name: params.get("name") ?? "",
    venue: params.get("venue") ?? "",
    category: params.get("category") ?? "",
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
    minPrice: readMinorParam(params.get("minPriceMinor"), "minPrice", errors),
    maxPrice: readMinorParam(params.get("maxPriceMinor"), "maxPrice", errors),
  };
  const resolved = resolveFilters(draft);

  return {
    draft,
    query: toQuery(resolved),
    errors: { ...errors, ...resolved.errors },
  };
}

export function buildDiscoveryParams(
  draft: DiscoveryDraft,
): BuiltDiscoveryParams {
  const resolved = resolveFilters(draft);

  return {
    params: toParams(resolved),
    query: toQuery(resolved),
    errors: resolved.errors,
  };
}
