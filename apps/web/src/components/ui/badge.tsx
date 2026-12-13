import type * as React from "react";

/*
 * Status pills use the reference's cream chip with uppercase monospace text.
 * Tones stay limited to read-only status, never actions, so a badge can never
 * be mistaken for a button.
 */
const toneClasses = {
  neutral: "bg-cream text-ink",
  success: "bg-olive text-ink",
  muted: "bg-sand text-muted",
  warning: "bg-burnt text-paper",
} as const;

export function Badge({
  tone = "neutral",
  className,
  ...props
}: React.ComponentProps<"span"> & {
  tone?: "neutral" | "success" | "muted" | "warning";
}): React.JSX.Element {
  return (
    <span
      className={[
        "inline-flex items-center gap-1 rounded-pill px-2.5 py-1",
        "font-mono text-[11px] font-bold uppercase leading-none tracking-[0.04em]",
        toneClasses[tone],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
