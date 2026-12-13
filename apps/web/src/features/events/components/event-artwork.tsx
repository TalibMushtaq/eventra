import type { PublicEvent } from "@app/contracts";
import type * as React from "react";
import { eventArtwork } from "../event-format";

/**
 * Cover image with a category-art fallback. Decorative by design: the entry's
 * title is always adjacent, so an empty alt keeps screen readers from hearing
 * the same name twice.
 */
export function EventArtwork({
  event,
  className,
  priority = false,
}: {
  event: Pick<PublicEvent, "category" | "coverImageUrl">;
  className?: string;
  priority?: boolean;
}): React.JSX.Element {
  return (
    <img
      src={eventArtwork(event)}
      alt=""
      aria-hidden="true"
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      className={className}
    />
  );
}
