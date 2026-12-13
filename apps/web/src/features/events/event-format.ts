import type { PublicEvent } from "@app/contracts";

/**
 * Exact formatting for integer minor units, including totals larger than
 * Number.MAX_SAFE_INTEGER, which the API sends as decimal strings.
 */
export function formatMinorUnits(value: string | bigint): string {
  const minor = typeof value === "string" ? BigInt(value) : value;
  const negative = minor < 0n;
  const absolute = negative ? -minor : minor;
  const rupees = absolute / 100n;
  const paise = absolute % 100n;
  const grouped = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(rupees);
  const amount =
    paise === 0n
      ? grouped
      : `${grouped}.${paise.toString().padStart(2, "0")}`;

  return `${negative ? "-" : ""}₹${amount}`;
}

/**
 * Price is stored in integer minor units. Format it for display without
 * inventing discounts or rounding away real paise.
 */
export function formatPrice(minorUnits: number): string {
  return formatMinorUnits(BigInt(minorUnits));
}

export function formatEventDate(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function isSoldOut(event: Pick<PublicEvent, "seatsAvailable">): boolean {
  return event.seatsAvailable <= 0;
}

// Category art is selected locally from the supplied assets; it is never
// presented as the organizer's own cover. Uploaded covers always win.
const CATEGORY_ART: Record<string, string> = {
  concert: "/images/catalog/live-concert.webp",
  music: "/images/catalog/jazz-club.webp",
  theatre: "/images/galleries/theatre/cover-wide-stage.webp",
  art: "/images/catalog/contemporary-gallery.webp",
  exhibition: "/images/catalog/sculpture-gallery.webp",
  market: "/images/catalog/night-market.webp",
  sport: "/images/catalog/night-basketball.webp",
  sports: "/images/catalog/night-basketball.webp",
  conference: "/images/catalog/theatre-performance.webp",
};

export const FALLBACK_EVENT_ART = "/images/catalog/contemporary-gallery.webp";

export function categoryArtwork(category: string): string {
  return CATEGORY_ART[category.trim().toLowerCase()] ?? FALLBACK_EVENT_ART;
}

export function eventArtwork(
  event: Pick<PublicEvent, "category" | "coverImageUrl">,
): string {
  return event.coverImageUrl ?? categoryArtwork(event.category);
}
