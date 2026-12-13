import type * as React from "react";

export type ButtonVariant = "primary" | "accent" | "outline" | "ghost" | "inverse";
export type ButtonSize = "md" | "sm";

/*
 * Pill controls follow the reference: at least 44px tall at the default size,
 * fully rounded, bold and lifted slightly on hover. Variants only change the
 * fill so every button keeps the same shape.
 */
const baseClasses = [
  "inline-flex items-center justify-center gap-[9px]",
  "rounded-pill border font-bold leading-none no-underline select-none",
  "transition-[background-color,color,border-color,transform] duration-200",
  "hover:-translate-y-0.5 active:translate-y-0",
  "disabled:pointer-events-none disabled:opacity-50",
].join(" ");

const variantClasses: Record<ButtonVariant, string> = {
  primary: "border-transparent bg-ink text-cream hover:bg-ink/90",
  accent: "border-transparent bg-orange text-ink hover:bg-orange/90",
  outline: "border-current bg-transparent text-ink hover:bg-ink/5",
  ghost: "border-transparent bg-transparent text-ink hover:bg-sand/60",
  // For dark ink surfaces; the light text is part of the variant, not a
  // caller override, so utility ordering cannot flip it.
  inverse: "border-cream/40 bg-transparent text-cream hover:bg-cream/10",
};

const sizeClasses: Record<ButtonSize, string> = {
  md: "min-h-11 px-[17px] py-2 text-[15px]",
  sm: "min-h-10 px-[13px] py-1.5 text-[13px]",
};

/**
 * Compose the button classes so router links can look like buttons without
 * duplicating the variant and size maps.
 *
 * The helper shares this file with the component because both form one public
 * button API; Fast Refresh therefore treats the module as non-component-only.
 */
// oxlint-disable-next-line react/only-export-components
export function buttonClasses(options?: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}): string {
  const { variant = "primary", size = "md", className } = options ?? {};

  return [baseClasses, variantClasses[variant], sizeClasses[size], className]
    .filter(Boolean)
    .join(" ");
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: React.ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}): React.JSX.Element {
  // Default to a non-submitting button so a stray control in a form cannot
  // trigger an unexpected mutation.
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, className })}
      {...props}
    />
  );
}
