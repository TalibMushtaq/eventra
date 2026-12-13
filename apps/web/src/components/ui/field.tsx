import type * as React from "react";

/**
 * Shared form scaffolding so labels, hints and errors stay wired to the input
 * through one predictable id scheme.
 */
export function Field({
  id,
  label,
  hint,
  error,
  children,
  className,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}): React.JSX.Element {
  return (
    <div className={["grid gap-1.5", className].filter(Boolean).join(" ")}>
      <label htmlFor={id} className="text-[13px] font-bold text-ink">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-[12px] text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-[12px] font-bold text-burnt"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Input({
  invalid = false,
  className,
  ...props
}: React.ComponentProps<"input"> & { invalid?: boolean }): React.JSX.Element {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={[
        "min-h-11 w-full rounded-lg border border-[#9c9285] bg-[#fffdf8] px-3 py-2 text-[15px] text-ink",
        "placeholder:text-muted/70 focus-visible:border-ink aria-invalid:border-burnt aria-invalid:bg-[#fff6f2]",
        "disabled:cursor-not-allowed disabled:opacity-60",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
