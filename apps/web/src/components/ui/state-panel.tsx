import type * as React from "react";

const toneStyles = {
  loading: {
    label: "Loading",
    labelClass: "text-muted",
    dotClass: "bg-muted",
  },
  empty: {
    label: "Nothing here yet",
    labelClass: "text-muted",
    dotClass: "bg-olive",
  },
  error: {
    label: "Something went wrong",
    labelClass: "text-burnt",
    dotClass: "bg-burnt",
  },
} as const;

export type StateTone = "loading" | "empty" | "error";

/*
 * Dashed paper notice from the reference rather than a generic card. Errors
 * interrupt with role="alert"; loading announces politely; empty stays silent
 * because it is the expected result of a successful query.
 */
export function StatePanel({
  tone,
  label,
  title,
  description,
  action,
  className,
}: {
  tone: StateTone;
  /** Overrides the tone's default kicker when the cause is more specific. */
  label?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}): React.JSX.Element {
  const styles = toneStyles[tone];

  const liveProps =
    tone === "error"
      ? ({ role: "alert" } as const)
      : tone === "loading"
        ? ({ role: "status", "aria-live": "polite" } as const)
        : {};

  return (
    <div
      {...liveProps}
      className={[
        "grid gap-2 rounded-card border border-dashed border-line bg-paper p-[21px]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <p
        className={[
          "flex items-center gap-2 font-mono text-[11px] font-bold uppercase leading-none tracking-[0.12em]",
          styles.labelClass,
        ].join(" ")}
      >
        <span
          aria-hidden="true"
          className={`size-[9px] rounded-full ${styles.dotClass}`}
        />
        {label ?? styles.label}
      </p>
      <p className="font-display text-[1.15rem] leading-tight tracking-[-0.04em]">
        {title}
      </p>
      {description ? (
        <p className="max-w-[52ch] text-[15px] text-muted">{description}</p>
      ) : null}
      {action ? (
        <div className="mt-1 flex flex-wrap items-center gap-2">{action}</div>
      ) : null}
    </div>
  );
}
