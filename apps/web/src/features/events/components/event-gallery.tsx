import { useEffect, useId, useRef, useState } from "react";
import type * as React from "react";
import type { PublicEvent } from "@app/contracts";
import { buttonClasses } from "../../../components/ui";

/**
 * One gallery tile. The image stays decorative because the button label
 * already names the photo and the position, so a screen reader hears the
 * action once instead of a duplicate filename or a generic "photo".
 */
function PhotoTile({
  src,
  label,
  onOpen,
  className,
}: {
  src: string;
  label: string;
  onOpen: (trigger: HTMLButtonElement) => void;
  className?: string;
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(event) => onOpen(event.currentTarget)}
      className={[
        "group relative overflow-hidden rounded-lg bg-sand",
        "focus-visible:outline-offset-2",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <img
        src={src}
        alt=""
        loading="lazy"
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.06]"
      />
    </button>
  );
}

/**
 * Supplied event photos only. Category artwork never stands in for a gallery:
 * if the organiser has not uploaded photos, the section does not render.
 *
 * A native `<dialog>` provides the modal layer, Escape handling and focus
 * containment in real browsers. The `open` attribute is set explicitly so the
 * viewer also works where `showModal` is unavailable (jsdom, old engines).
 */
export function EventGallery({
  event,
}: {
  event: PublicEvent;
}): React.JSX.Element | null {
  const images = event.galleryImageUrls;
  const total = images.length;
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  // The element that opened the viewer is remembered so focus can return to
  // the exact thumbnail the reader used, not merely to the gallery.
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);
  const titleId = useId();
  const open = activeIndex !== null;

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (open) {
      // Call showModal first: an already-open dialog rejects it. Engines
      // without the method (jsdom) fall back to the plain open attribute.
      try {
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else {
          dialog.setAttribute("open", "");
        }
      } catch {
        dialog.setAttribute("open", "");
      }
      wasOpenRef.current = true;
      closeRef.current?.focus();
      return;
    }

    if (dialog.open) {
      dialog.close?.();
    }
    dialog.removeAttribute("open");

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      lastTriggerRef.current?.focus();
    }
  }, [open]);

  // A modal already blocks interaction; the scroll lock stops the page behind
  // it from moving on touch and trackpad gestures. The previous value is
  // restored verbatim so another overlay's lock is not overridden.
  useEffect(() => {
    if (!open) {
      return;
    }

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (total === 0) {
    return null;
  }

  function closeViewer(): void {
    setActiveIndex(null);
  }

  function step(direction: -1 | 1): void {
    setActiveIndex((current) => {
      if (current === null) {
        return current;
      }

      return Math.min(Math.max(current + direction, 0), total - 1);
    });
  }

  function handleKeyDown(
    event: React.KeyboardEvent<HTMLDialogElement>,
  ): void {
    if (activeIndex === null) {
      return;
    }

    if (event.key === "Escape") {
      // Native cancel is handled separately; preventing the default here keeps
      // React state and the dialog's open attribute in step.
      event.preventDefault();
      closeViewer();
      return;
    }

    if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    }
  }

  const active = activeIndex === null ? null : images[activeIndex];
  const activeNumber = activeIndex === null ? 0 : activeIndex + 1;

  return (
    <>
      {total === 1 ? (
        <div className="grid">
          <PhotoTile
            src={images[0]}
            label={`Open photo 1 of 1 for ${event.name}`}
            className="h-[clamp(190px,36vw,340px)] w-full"
            onOpen={(trigger) => {
              lastTriggerRef.current = trigger;
              setActiveIndex(0);
            }}
          />
        </div>
      ) : (
        <div
          className={
            total === 3
              ? "grid grid-cols-2 auto-rows-[84px] gap-2 sm:auto-rows-[120px] sm:grid-cols-[1.45fr_1fr]"
              : "grid grid-cols-2 auto-rows-[84px] gap-2 sm:auto-rows-[120px]"
          }
        >
          {images.map((src, index) => {
            // The lead photo is the tall cell for three photos; pairs share the
            // height. Four or more use even rows so no cell is left empty.
            const tall = total === 2 || (total === 3 && index === 0);

            return (
              <PhotoTile
                key={`${src}-${index}`}
                src={src}
                label={`Open photo ${index + 1} of ${total} for ${event.name}`}
                className={tall ? "row-span-2" : undefined}
                onOpen={(trigger) => {
                  lastTriggerRef.current = trigger;
                  setActiveIndex(index);
                }}
              />
            );
          })}
        </div>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby={open ? titleId : undefined}
        onCancel={(event) => {
          // Own the close path so the viewer state, not the browser default,
          // decides when the panel disappears.
          event.preventDefault();
          closeViewer();
        }}
        onClick={(event) => {
          // A click on the dialog itself is a backdrop click; the panel stops
          // propagation so interacting with the photo or controls is safe.
          if (event.target === dialogRef.current) {
            closeViewer();
          }
        }}
        onKeyDown={handleKeyDown}
        className="m-auto max-h-[calc(100vh_-_2rem)] w-[min(920px,calc(100%_-_26px))] max-w-none overflow-y-auto rounded-card border border-line bg-paper p-0 text-ink backdrop:bg-ink/80"
      >
        {active === null ? null : (
          <div
            className="grid gap-4 p-4 sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2
                id={titleId}
                className="font-display text-[clamp(1.4rem,3vw,2rem)] leading-[1.05] tracking-[-0.04em]"
              >
                {event.name}
              </h2>
              <button
                ref={closeRef}
                type="button"
                onClick={closeViewer}
                className={buttonClasses({ variant: "outline" })}
              >
                Close
              </button>
            </div>

            <img
              src={active}
              alt={`${event.name} photo ${activeNumber} of ${total}`}
              className="max-h-[70vh] w-full rounded-lg bg-ink object-contain"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => step(-1)}
                disabled={activeIndex === 0}
                className={buttonClasses({ variant: "outline" })}
              >
                <span aria-hidden="true">←</span> Previous
              </button>

              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                Photo {activeNumber} of {total}
              </p>

              <button
                type="button"
                onClick={() => step(1)}
                disabled={activeIndex === total - 1}
                className={buttonClasses({ variant: "outline" })}
              >
                Next <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
