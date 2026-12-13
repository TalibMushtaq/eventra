import type * as React from "react";

/*
 * Orange ticket stub with side notches and an "E" cut from ink bars, echoing
 * the reference mark. Size comes from width/height attributes so a consumer's
 * height utility can override it without fighting a default class.
 */
export function BrandMark({
  className,
}: {
  className?: string;
}): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 40 32"
      width="31"
      height="24"
      className={["shrink-0 text-orange", className].filter(Boolean).join(" ")}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M6.5 1.5H33.5Q35.5 1.5 35.5 3.5V12.5A3.5 3.5 0 0 0 35.5 19.5V28.5Q35.5 30.5 33.5 30.5H6.5Q4.5 30.5 4.5 28.5V19.5A3.5 3.5 0 0 0 4.5 12.5V3.5Q4.5 1.5 6.5 1.5Z"
        fill="currentColor"
      />
      {/* Nested color keeps the letter dark even when the mark is reused on ink. */}
      <g
        className="text-ink"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      >
        <path d="M14 11H26" />
        <path d="M14 16H22" />
        <path d="M14 21H26" />
      </g>
    </svg>
  );
}

export function Logo({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}): React.JSX.Element {
  return (
    <span
      // No text color here: the wordmark inherits from its host so the same
      // logo works on cream pages and the ink header.
      className={["inline-flex items-center gap-[10px]", className]
        .filter(Boolean)
        .join(" ")}
    >
      <BrandMark className="h-6 w-auto" />
      {compact ? null : (
        <span className="font-display text-[23px] leading-none font-[1000] tracking-[-0.08em] whitespace-nowrap">
          Eventra
        </span>
      )}
    </span>
  );
}
