import { POSTGRES_INTEGER_MAX, isSafeImageUrl } from "@app/contracts";

/**
 * Form-level conversions for the admin event editor.
 *
 * The API stores prices as integer minor units and start times as absolute
 * instants, while a browser form deals in rupee strings and zone-less
 * `datetime-local` values. Keeping both directions here lets the dialog only
 * assemble payloads and lets the tests pin the edge cases without a DOM.
 */

export type PriceConversion = { minor: number } | { error: string };

// Exactly one optional group of one or two decimals: no signs, exponents,
// thousands separators or a trailing dot reach the BigInt conversion.
const RUPEE_PATTERN = /^\d+(\.\d{1,2})?$/;

const PRICE_FORMAT_ERROR =
  "Enter a price with up to 2 decimal places, for example 1250.50.";

/**
 * Convert a rupee input into exact minor units.
 *
 * Parsing the whole and fractional parts separately keeps `"1250.50"` an exact
 * 125050 instead of the 125049.999… a float multiplication can produce. The
 * bound is PostgreSQL's INTEGER range, which is what the contract enforces.
 */
export function rupeesToMinor(value: string): PriceConversion {
  const trimmed = value.trim();

  if (trimmed === "") {
    return { error: "Enter a ticket price." };
  }

  if (!RUPEE_PATTERN.test(trimmed)) {
    return { error: PRICE_FORMAT_ERROR };
  }

  const [whole, fraction = ""] = trimmed.split(".");
  const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));

  if (minor > BigInt(POSTGRES_INTEGER_MAX)) {
    return {
      error: `The ticket price must be at most ₹${minorToRupees(POSTGRES_INTEGER_MAX)}.`,
    };
  }

  return { minor: Number(minor) };
}

/**
 * Render minor units for a price input: whole rupees omit the paise suffix so
 * an unchanged `65000` round-trips as `"650"`, not `"650.00"`.
 */
export function minorToRupees(minor: number): string {
  const value = BigInt(minor);
  const rupees = value / 100n;
  const paise = value % 100n;

  return paise === 0n
    ? rupees.toString()
    : `${rupees.toString()}.${paise.toString().padStart(2, "0")}`;
}

/**
 * Format an instant as the local `datetime-local` value the browser expects.
 *
 * Shifting by the negative timezone offset (the same approach as the design
 * reference) moves the UTC instant onto the wall clock the admin sees, without
 * relying on locale formatting that can reorder the date.
 */
export function toLocalDateTimeInput(iso: string): string {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);

  return local.toISOString().slice(0, 16);
}

/**
 * The shared contract owns URL safety; this alias keeps the preview helper
 * name used by the form and its tests.
 */
export const isPreviewableImageUrl = isSafeImageUrl;

// `datetime-local` sends `YYYY-MM-DDTHH:mm`; anything else is a partial or
// malformed value and must not silently become a date.
const LOCAL_DATETIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/**
 * Convert a local `datetime-local` value back to an absolute instant.
 *
 * The component checks that the parsed local fields match the input so an
 * impossible date such as 30 February is rejected instead of being rolled over
 * into March and rescheduling the event by accident.
 */
export function fromLocalDateTimeInput(value: string): string {
  const match = LOCAL_DATETIME_PATTERN.exec(value.trim());

  if (!match) {
    return "";
  }

  const [, year, month, day, hour, minute] = match;
  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    0,
    0,
  );

  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== Number(year) ||
    date.getMonth() !== Number(month) - 1 ||
    date.getDate() !== Number(day) ||
    date.getHours() !== Number(hour) ||
    date.getMinutes() !== Number(minute)
  ) {
    return "";
  }

  return date.toISOString();
}
