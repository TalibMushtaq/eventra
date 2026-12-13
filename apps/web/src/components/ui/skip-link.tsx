import type * as React from "react";

/*
 * Off-screen link revealed on keyboard focus. Styling lives in index.css so
 * the focus transition is part of the shared base layer.
 */
export function SkipLink({
  href = "#main",
}: {
  href?: string;
} = {}): React.JSX.Element {
  return (
    <a className="skip-link" href={href}>
      Skip to content
    </a>
  );
}
