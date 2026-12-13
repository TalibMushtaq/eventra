import type * as React from "react";

/*
 * Section header shared by catalog, bookings and admin screens: optional mono
 * eyebrow with the orange tick, a display heading that owns the accessible
 * name through `id`, and an optional trailing action group.
 */
export function SectionHeading({
  id,
  eyebrow,
  title,
  action,
  className,
}: {
  id?: string;
  eyebrow?: string;
  title: string;
  action?: React.ReactNode;
  className?: string;
}): React.JSX.Element {
  return (
    <div
      className={[
        "flex flex-wrap items-end justify-between gap-4",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="grid gap-2">
        {eyebrow ? (
          <p className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase leading-none tracking-[0.12em] text-muted">
            <span
              aria-hidden="true"
              className="size-[9px] rounded-full bg-orange"
            />
            {eyebrow}
          </p>
        ) : null}
        <h2
          id={id}
          className="font-display text-[clamp(1.8rem,4vw,2.85rem)] leading-[1.03] tracking-[-0.06em]"
        >
          {title}
        </h2>
      </div>
      {action ? (
        <div className="flex flex-wrap items-center gap-2">{action}</div>
      ) : null}
    </div>
  );
}
