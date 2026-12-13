import type * as React from "react";

/*
 * Page-width wrapper. The `.shell` class owns the 1320px cap and the
 * responsive gutters, so layout code never repeats those measurements.
 */
export function Container({
  className,
  ...props
}: React.ComponentProps<"div">): React.JSX.Element {
  return (
    <div className={["shell", className].filter(Boolean).join(" ")} {...props} />
  );
}
