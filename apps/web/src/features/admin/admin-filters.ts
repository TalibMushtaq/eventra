import type { PublicEvent } from "@app/contracts";

/**
 * Client-side working set for the admin dashboard.
 *
 * The server owns ordering and the upcoming-only boundary, so this module
 * never sorts or time-filters: it narrows the collection the API returned and
 * keeps that order intact.
 */
export interface AdminFilters {
  query: string;
  /** "" means every category. */
  category: string;
}

export const EMPTY_ADMIN_FILTERS: AdminFilters = { query: "", category: "" };

/**
 * Name, code and venue form one search box because an organiser usually
 * remembers only one of them. Category stays a separate exact match so it
 * cannot be confused with free text.
 */
export function filterAdminEvents(
  events: PublicEvent[],
  filters: AdminFilters,
): PublicEvent[] {
  const query = filters.query.trim().toLowerCase();
  const category = filters.category.trim().toLowerCase();

  return events.filter((event) => {
    const matchesQuery =
      query === "" ||
      event.name.toLowerCase().includes(query) ||
      event.eventCode.toLowerCase().includes(query) ||
      event.venue.toLowerCase().includes(query);

    if (!matchesQuery) {
      return false;
    }

    return category === "" || event.category.trim().toLowerCase() === category;
  });
}

/**
 * Category options for the filter select, in first-seen order so the list does
 * not reshuffle after every mutation. Casing is deduped the same way the
 * filter compares it, and the first display spelling wins.
 */
export function adminCategories(events: PublicEvent[]): string[] {
  const seen = new Set<string>();
  const categories: string[] = [];

  for (const event of events) {
    const label = event.category.trim();
    const key = label.toLowerCase();

    if (label === "" || seen.has(key)) {
      continue;
    }

    seen.add(key);
    categories.push(label);
  }

  return categories;
}
