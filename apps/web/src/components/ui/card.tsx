import type * as React from "react";

/*
 * Paper panel used for event cards, forms and notices: 1px divider border and
 * the 13px card radius. Padding and layout stay with the consumer because the
 * same card wraps posters, ticket stubs and plain content blocks.
 */
export function Card({
  className,
  ...props
}: React.ComponentProps<"div">): React.JSX.Element {
  return (
    <div
      className={[
        "rounded-card border border-line bg-paper text-ink",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
