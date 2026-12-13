import { useEffect, useId, useRef, useState } from "react";
import type * as React from "react";
import {
  EVENT_DESCRIPTION_MAX_LENGTH,
  EVENT_GALLERY_MAX_IMAGES,
  EVENT_IMAGE_URL_MAX_LENGTH,
  POSTGRES_INTEGER_MAX,
  createEventSchema,
  updateEventSchema,
} from "@app/contracts";
import type { PublicEvent } from "@app/contracts";
import { Link } from "react-router-dom";
import { Button, Field, Input } from "../../../components/ui";
import { ApiError, api } from "../../../lib/api";
import {
  fromLocalDateTimeInput,
  isPreviewableImageUrl,
  minorToRupees,
  rupeesToMinor,
  toLocalDateTimeInput,
} from "../event-form-utils";
import { ImageUploadButton } from "./image-upload-button";

/**
 * Create and edit dialogs for the admin event dashboard.
 *
 * The dashboard owns the list and refreshes it after a save; this module owns
 * only the editable copy of one event and the two API calls. Inventory is
 * deliberately absent from the edit payload: capacity and availability have
 * their own locked operations, and the contract's strict schema would reject
 * them here anyway.
 */

interface FormState {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  // Local wall-clock value for the datetime-local control, never the ISO
  // instant the API stores.
  startsAt: string;
  // Rupees as typed, converted with BigInt only when the payload is assembled.
  price: string;
  capacity: string;
  description: string;
  coverImageUrl: string;
  galleryImageUrls: string[];
  latitude: string;
  longitude: string;
}

type FormField =
  | "eventCode"
  | "name"
  | "venue"
  | "category"
  | "startsAt"
  | "ticketPriceMinor"
  | "capacity"
  | "description"
  | "coverImageUrl"
  | "galleryImageUrls"
  | "latitude"
  | "longitude";

type FieldErrors = Partial<Record<FormField, string>>;

// Every editable text control except the gallery rows; the rows own their own
// list mutations so they are not routed through this setter.
type TextField = Exclude<keyof FormState, "galleryImageUrls">;

const FORM_FIELDS: ReadonlySet<string> = new Set<FormField>([
  "eventCode",
  "name",
  "venue",
  "category",
  "startsAt",
  "ticketPriceMinor",
  "capacity",
  "description",
  "coverImageUrl",
  "galleryImageUrls",
  "latitude",
  "longitude",
]);

// Zod's generated messages describe the schema, not the admin's next action.
// Each field therefore gets one friendly message for any schema violation;
// pre-checks in the component handle the specific missing-value cases.
const FIELD_MESSAGES: Record<FormField, string> = {
  eventCode: "Use an event code of 64 characters or fewer.",
  name: "Use an event name of 200 characters or fewer.",
  venue: "Use a venue of 200 characters or fewer.",
  category: "Use a category of 100 characters or fewer.",
  startsAt: "Enter a valid start date and time.",
  ticketPriceMinor: "Enter a valid ticket price.",
  capacity: `Enter a whole number between 1 and ${POSTGRES_INTEGER_MAX}.`,
  description: `Use ${EVENT_DESCRIPTION_MAX_LENGTH} characters or fewer.`,
  coverImageUrl: "Use a local /path or a full https:// image URL.",
  galleryImageUrls: `Use up to ${EVENT_GALLERY_MAX_IMAGES} local /path or https:// image URLs.`,
  latitude: "Enter a latitude between -90 and 90.",
  longitude: "Enter a longitude between -180 and 180.",
};

function emptyForm(): FormState {
  return {
    eventCode: "",
    name: "",
    venue: "",
    category: "",
    startsAt: "",
    price: "",
    capacity: "",
    description: "",
    coverImageUrl: "",
    galleryImageUrls: [],
    latitude: "",
    longitude: "",
  };
}

function formFromEvent(event: PublicEvent): FormState {
  return {
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: toLocalDateTimeInput(event.startsAt),
    price: minorToRupees(event.ticketPriceMinor),
    capacity: String(event.capacity),
    description: event.description ?? "",
    coverImageUrl: event.coverImageUrl ?? "",
    galleryImageUrls: [...event.galleryImageUrls],
    latitude: event.latitude === null ? "" : String(event.latitude),
    longitude: event.longitude === null ? "" : String(event.longitude),
  };
}

function toFormField(value: PropertyKey | undefined): FormField | null {
  if (typeof value !== "string" || !FORM_FIELDS.has(value)) {
    return null;
  }

  return value as FormField;
}

/**
 * Reduce Zod issues to the first message per field.
 *
 * Gallery item paths (`galleryImageUrls.0`) collapse onto their field, and the
 * coordinate-pair refinement keeps its own wording because "between -90 and
 * 90" would misdescribe a half-filled pair.
 */
function toFieldErrors(
  issues: ReadonlyArray<{ path: readonly PropertyKey[]; message: string }>,
): FieldErrors {
  const errors: FieldErrors = {};

  for (const issue of issues) {
    const field = toFormField(issue.path[0]);

    if (field === null || errors[field] !== undefined) {
      continue;
    }

    const paired =
      (field === "latitude" || field === "longitude") &&
      issue.message.includes("together");

    errors[field] = paired
      ? "Enter both latitude and longitude, or clear both."
      : FIELD_MESSAGES[field];
  }

  return errors;
}

// One computed property key at a time keeps the result assignable to the
// field-error map without an index-signature cast.
function fieldError(field: FormField, message: string): FieldErrors {
  const errors: FieldErrors = {};
  errors[field] = message;
  return errors;
}

interface ServerFeedback {
  message: string;
  field?: FormField;
  signIn?: boolean;
  retryable?: boolean;
}

function serverFeedback(error: unknown, isEdit: boolean): ServerFeedback {
  if (!(error instanceof ApiError)) {
    return { message: "We could not save this event.", retryable: true };
  }

  if (error.code === "EVENT_CODE_IN_USE") {
    return {
      message: "That event code is already in use.",
      field: "eventCode",
    };
  }

  if (error.code === "EVENT_HAS_CONFIRMED_BOOKINGS") {
    return {
      message: "Events with confirmed bookings cannot be rescheduled.",
      field: "startsAt",
    };
  }

  if (error.code === "EVENT_ALREADY_STARTED") {
    return {
      message: "This event has already started and cannot be rescheduled.",
      field: "startsAt",
    };
  }

  if (error.code === "VALIDATION_ERROR") {
    return { message: error.message };
  }

  if (error.status === 0) {
    return {
      message: "Cannot reach the server. Check your connection and try again.",
      retryable: true,
    };
  }

  if (error.status === 401) {
    return {
      message: "Your session has ended. Sign in again to manage events.",
      signIn: true,
    };
  }

  if (error.status === 403) {
    return { message: "You do not have access to manage events." };
  }

  if (error.status === 404 && isEdit) {
    return { message: "This event is no longer available." };
  }

  if (error.status >= 500) {
    return { message: "We could not save this event.", retryable: true };
  }

  return { message: "We could not save this event." };
}

// The shared Input styles do not cover a textarea, so the description mirrors
// them with tokens rather than hardcoded colours.
const TEXTAREA_CLASSES = [
  "min-h-24 w-full resize-y rounded-lg border border-line bg-paper px-3 py-2",
  "text-[15px] text-ink placeholder:text-muted/70",
  "focus-visible:border-ink aria-invalid:border-burnt aria-invalid:bg-burnt/5",
  "disabled:cursor-not-allowed disabled:opacity-60",
].join(" ");

/**
 * Preview for one gallery row. Unsafe or broken URLs leave the row's text and
 * Remove button usable without ever putting the URL into an `src`.
 */
function GalleryPreview({ src }: { src: string }): React.JSX.Element {
  const [failed, setFailed] = useState(false);

  if (!isPreviewableImageUrl(src) || failed) {
    return (
      <span className="grid h-14 w-20 shrink-0 place-items-center rounded border border-dashed border-line bg-sand/40 text-[10px] text-muted">
        No preview
      </span>
    );
  }

  return (
    <img
      src={src}
      alt=""
      className="h-14 w-20 shrink-0 rounded border border-line bg-sand object-cover"
      onError={() => setFailed(true)}
    />
  );
}

function EventForm({
  event,
  onSaved,
}: {
  event: PublicEvent | null;
  onSaved: (event: PublicEvent) => void;
}): React.JSX.Element {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  // Distinct from the description field's id so the dialog's intro paragraph
  // cannot steal the textarea's label association.
  const dialogDescriptionId = `${baseId}-dialog-description`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const wasOpen = useRef(false);
  // A double click can land before the disabled render, so the guard is
  // synchronous rather than derived from state.
  const inFlight = useRef(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(() =>
    event ? formFromEvent(event) : emptyForm(),
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [feedback, setFeedback] = useState<ServerFeedback | null>(null);
  const [pending, setPending] = useState(false);
  const [galleryDraft, setGalleryDraft] = useState("");
  const [coverFailed, setCoverFailed] = useState(false);
  // Uploads are owned by their controls but the dialog must not save or close
  // while bytes are still travelling and the URL has not landed in the form.
  const [uploadingCount, setUploadingCount] = useState(0);

  const isEdit = event !== null;
  const title = isEdit ? "Edit event" : "Create event";
  const submitLabel = isEdit ? "Save changes" : "Create event";
  const pendingLabel = isEdit ? "Saving…" : "Creating…";

  function fieldId(field: FormField | "galleryDraft" | "price"): string {
    return `${baseId}-${field}`;
  }

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (open) {
      // Call showModal first: an already-open dialog rejects it. Engines
      // without the method (jsdom) fall back to the plain open attribute,
      // which still exposes the content to assistive tech and tests.
      try {
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else {
          dialog.setAttribute("open", "");
        }
      } catch {
        dialog.setAttribute("open", "");
      }

      wasOpen.current = true;

      const firstField = dialog.querySelector<HTMLElement>(
        "[data-autofocus]",
      );

      (firstField ?? headingRef.current)?.focus();
      return;
    }

    if (dialog.open) {
      dialog.close?.();
    }
    dialog.removeAttribute("open");

    if (wasOpen.current) {
      wasOpen.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  // The modal layer already stops interaction; the scroll lock stops the page
  // behind it from moving on touch and trackpad gestures.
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

  function requestClose(): void {
    // The save must stay able to report its outcome, so close requests are
    // ignored until the in-flight request settles. An upload is part of the
    // same unsaved edit and must not be abandoned mid-flight either.
    if (inFlight.current || uploadingCount > 0) {
      return;
    }

    setOpen(false);
  }

  function openDialog(): void {
    // Re-seed from the current row every time: a successful save or another
    // admin refresh can replace the prop while the dialog is closed.
    setForm(event ? formFromEvent(event) : emptyForm());
    setFieldErrors({});
    setFeedback(null);
    setGalleryDraft("");
    setCoverFailed(false);
    setOpen(true);
  }

  function setText(field: TextField, value: string): void {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      // The price control is named "price" in the form but its contract field
      // (and therefore its message) is ticketPriceMinor.
      const errorField: FormField =
        field === "price" ? "ticketPriceMinor" : field;
      const affected: FormField[] =
        errorField === "latitude" || errorField === "longitude"
          ? ["latitude", "longitude"]
          : [errorField];

      if (!affected.some((key) => current[key] !== undefined)) {
        return current;
      }

      const next = { ...current };

      for (const key of affected) {
        delete next[key];
      }

      return next;
    });
  }

  function clearFieldError(field: FormField): void {
    setFieldErrors((current) => {
      if (current[field] === undefined) {
        return current;
      }

      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function addGalleryImage(): void {
    const url = galleryDraft.trim();

    if (url === "" || form.galleryImageUrls.length >= EVENT_GALLERY_MAX_IMAGES) {
      return;
    }

    // Reject unsafe URLs at the input so the organiser sees the problem next
    // to the field instead of after assembling the whole payload.
    if (!isPreviewableImageUrl(url)) {
      setFieldErrors((current) => ({
        ...current,
        galleryImageUrls: "Use a local /path or a full https:// image URL.",
      }));
      return;
    }

    setForm((current) => ({
      ...current,
      galleryImageUrls: [...current.galleryImageUrls, url],
    }));
    setGalleryDraft("");
    clearFieldError("galleryImageUrls");
  }

  function removeGalleryImage(index: number): void {
    setForm((current) => ({
      ...current,
      galleryImageUrls: current.galleryImageUrls.filter(
        (_url, position) => position !== index,
      ),
    }));
    clearFieldError("galleryImageUrls");
  }

  function trackUpload(uploading: boolean): void {
    setUploadingCount((current) =>
      uploading ? current + 1 : Math.max(0, current - 1),
    );
  }

  function acceptCoverUpload(url: string): void {
    setCoverFailed(false);
    setText("coverImageUrl", url);
    clearFieldError("coverImageUrl");
  }

  function acceptGalleryUpload(url: string): void {
    setForm((current) => {
      // The control is hidden at the limit, but a batch that arrives while the
      // form is re-rendering must not create a ninth gallery entry.
      if (current.galleryImageUrls.length >= EVENT_GALLERY_MAX_IMAGES) {
        return current;
      }

      return {
        ...current,
        galleryImageUrls: [...current.galleryImageUrls, url],
      };
    });
    clearFieldError("galleryImageUrls");
  }

  function rejectIssues(
    issues: ReadonlyArray<{ path: readonly PropertyKey[]; message: string }>,
  ): void {
    const errors = toFieldErrors(issues);
    setFieldErrors(errors);

    if (Object.keys(errors).length === 0) {
      setFeedback({ message: "Check the highlighted fields and try again." });
    }
  }

  async function submit(): Promise<void> {
    if (inFlight.current) {
      return;
    }

    if (uploadingCount > 0) {
      setFeedback({ message: "Wait for the image upload to finish." });
      return;
    }

    setFeedback(null);

    const errors: FieldErrors = {};
    const eventCode = form.eventCode.trim();
    const name = form.name.trim();
    const venue = form.venue.trim();
    const category = form.category.trim();

    if (eventCode === "") {
      errors.eventCode = "Enter an event code.";
    }

    if (name === "") {
      errors.name = "Enter an event name.";
    }

    if (venue === "") {
      errors.venue = "Enter a venue.";
    }

    if (category === "") {
      errors.category = "Enter a category.";
    }

    const priceResult = rupeesToMinor(form.price);
    let ticketPriceMinor: number | null = null;

    if ("error" in priceResult) {
      errors.ticketPriceMinor = priceResult.error;
    } else {
      ticketPriceMinor = priceResult.minor;
    }

    // An unchanged local value means the organiser edited metadata only. Send
    // the stored instant verbatim so the server cannot read a rounding-driven
    // one-minute shift as a reschedule of a booked event.
    const storedStart = event ? toLocalDateTimeInput(event.startsAt) : "";
    let startsAt = "";

    if (event && storedStart !== "" && form.startsAt === storedStart) {
      startsAt = event.startsAt;
    } else {
      startsAt = fromLocalDateTimeInput(form.startsAt);

      if (startsAt === "") {
        errors.startsAt = "Enter a valid start date and time.";
      }
    }

    let capacity: number | null = null;

    if (!isEdit) {
      const rawCapacity = form.capacity.trim();

      if (!/^\d+$/.test(rawCapacity)) {
        errors.capacity = FIELD_MESSAGES.capacity;
      } else {
        const value = Number(rawCapacity);

        if (
          !Number.isSafeInteger(value) ||
          value < 1 ||
          value > POSTGRES_INTEGER_MAX
        ) {
          errors.capacity = FIELD_MESSAGES.capacity;
        } else {
          capacity = value;
        }
      }
    }

    const latitudeText = form.latitude.trim();
    const longitudeText = form.longitude.trim();
    let latitude: number | null = null;
    let longitude: number | null = null;

    if (latitudeText === "" || longitudeText === "") {
      if (latitudeText !== "" || longitudeText !== "") {
        errors.latitude = "Enter both latitude and longitude, or clear both.";
      }
    } else {
      const lat = Number(latitudeText);
      const lon = Number(longitudeText);

      if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        errors.latitude = FIELD_MESSAGES.latitude;
      } else {
        latitude = lat;
      }

      if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
        errors.longitude = FIELD_MESSAGES.longitude;
      } else {
        longitude = lon;
      }
    }

    if (form.galleryImageUrls.length > EVENT_GALLERY_MAX_IMAGES) {
      errors.galleryImageUrls = FIELD_MESSAGES.galleryImageUrls;
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    // Metadata is always explicit. Blank values become null (and an empty
    // gallery an empty array), while unchanged values round-trip, so the
    // contract's preserve-on-omit behaviour is never relied on accidentally.
    const base = {
      eventCode,
      name,
      venue,
      category,
      startsAt,
      ticketPriceMinor: ticketPriceMinor ?? 0,
      description: form.description.trim() === "" ? null : form.description.trim(),
      coverImageUrl:
        form.coverImageUrl.trim() === "" ? null : form.coverImageUrl.trim(),
      galleryImageUrls: [...form.galleryImageUrls],
      latitude,
      longitude,
    };

    let send: () => Promise<{ event: PublicEvent }>;

    if (event === null) {
      const parsed = createEventSchema.safeParse({
        ...base,
        capacity: capacity ?? 0,
      });

      if (!parsed.success) {
        rejectIssues(parsed.error.issues);
        return;
      }

      send = () => api.events.create(parsed.data);
    } else {
      const parsed = updateEventSchema.safeParse(base);

      if (!parsed.success) {
        rejectIssues(parsed.error.issues);
        return;
      }

      send = () => api.events.update(event.id, parsed.data);
    }

    setFieldErrors({});
    inFlight.current = true;
    setPending(true);

    let savedEvent: PublicEvent;

    try {
      savedEvent = (await send()).event;
    } catch (error) {
      inFlight.current = false;
      setPending(false);
      const next = serverFeedback(error, isEdit);

      if (next.field) {
        setFieldErrors(fieldError(next.field, next.message));
      } else {
        setFeedback(next);
      }

      return;
    }

    inFlight.current = false;
    setPending(false);

    if (!isEdit) {
      setForm(emptyForm());
      setGalleryDraft("");
    }

    setOpen(false);
    onSaved(savedEvent);
  }

  const coverUrl = form.coverImageUrl.trim();
  const showCoverPreview =
    coverUrl !== "" && isPreviewableImageUrl(coverUrl) && !coverFailed;

  return (
    <>
      <Button
        ref={triggerRef}
        variant={isEdit ? "outline" : "accent"}
        aria-haspopup="dialog"
        onClick={openDialog}
      >
        {isEdit ? "Edit" : "Create event"}
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={open ? titleId : undefined}
        aria-describedby={open ? dialogDescriptionId : undefined}
        aria-busy={pending || uploadingCount > 0}
        onCancel={(cancelEvent) => {
          // Own the close path so React state, not the browser default,
          // decides whether the dialog disappears.
          cancelEvent.preventDefault();
          requestClose();
        }}
        onClick={(clickEvent) => {
          // A click on the dialog itself is a backdrop click; the panel stops
          // propagation so interacting with its controls is safe.
          if (clickEvent.target === dialogRef.current) {
            requestClose();
          }
        }}
        onKeyDown={(keyEvent) => {
          if (keyEvent.key === "Escape") {
            keyEvent.preventDefault();
            requestClose();
            return;
          }

          // A native modal makes the page inert but still lets Tab reach the
          // browser chrome; wrapping at the ends keeps focus inside the form.
          if (keyEvent.key === "Tab" && dialogRef.current) {
            const focusable = Array.from(
              dialogRef.current.querySelectorAll<HTMLElement>(
                "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
              ),
            );

            if (focusable.length === 0) {
              return;
            }

            const first = focusable[0];
            const last = focusable[focusable.length - 1];

            if (keyEvent.shiftKey && document.activeElement === first) {
              keyEvent.preventDefault();
              last.focus();
            } else if (!keyEvent.shiftKey && document.activeElement === last) {
              keyEvent.preventDefault();
              first.focus();
            }
          }
        }}
        className="m-auto max-h-[calc(100vh_-_2rem)] w-[min(720px,calc(100%_-_26px))] max-w-none overflow-y-auto border-0 bg-transparent p-0 text-ink backdrop:bg-ink/80"
      >
        {open ? (
          <div
            className="grid gap-5 rounded-card border border-line bg-paper p-5 sm:p-6"
            onClick={(clickEvent) => clickEvent.stopPropagation()}
          >
            <div className="grid gap-1">
              <h2
                ref={headingRef}
                id={titleId}
                tabIndex={-1}
                className="font-display text-[clamp(1.5rem,4vw,2rem)] font-black leading-[1.05] tracking-[-0.04em]"
              >
                {title}
              </h2>
              <p
                id={dialogDescriptionId}
                className="text-[13px] leading-relaxed text-muted"
              >
                {isEdit
                  ? "Update the listing details. Inventory changes use Add seats."
                  : "Publish a new listing to the upcoming catalogue."}
              </p>
            </div>

            <form
              noValidate
              onSubmit={(formEvent) => {
                formEvent.preventDefault();
                void submit();
              }}
              className="grid gap-4 sm:grid-cols-2"
            >
              {feedback ? (
                <div
                  role="alert"
                  className="grid gap-2 rounded-lg border border-burnt/50 bg-paper p-3 text-[13px] text-burnt sm:col-span-2"
                >
                  <p>{feedback.message}</p>
                  {feedback.signIn ? (
                    <Link
                      to="/login"
                      // A stale auth provider would bounce straight back from
                      // /login, so the session error forces a fresh document.
                      reloadDocument
                      discover="none"
                      className="w-fit font-bold text-ink underline decoration-2 underline-offset-2"
                    >
                      Sign in
                    </Link>
                  ) : null}
                  {feedback.retryable ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-fit text-ink"
                      disabled={pending}
                      onClick={() => void submit()}
                    >
                      Try again
                    </Button>
                  ) : null}
                </div>
              ) : null}

              <Field
                id={fieldId("eventCode")}
                label="Event code"
                error={fieldErrors.eventCode}
              >
                <Input
                  id={fieldId("eventCode")}
                  name="eventCode"
                  value={form.eventCode}
                  required
                  maxLength={64}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  data-autofocus
                  invalid={Boolean(fieldErrors.eventCode)}
                  aria-describedby={
                    fieldErrors.eventCode
                      ? `${fieldId("eventCode")}-error`
                      : undefined
                  }
                  onChange={(changeEvent) =>
                    setText("eventCode", changeEvent.target.value)
                  }
                />
              </Field>

              <Field
                id={fieldId("category")}
                label="Category"
                error={fieldErrors.category}
              >
                <Input
                  id={fieldId("category")}
                  name="category"
                  value={form.category}
                  required
                  maxLength={100}
                  invalid={Boolean(fieldErrors.category)}
                  aria-describedby={
                    fieldErrors.category
                      ? `${fieldId("category")}-error`
                      : undefined
                  }
                  onChange={(changeEvent) =>
                    setText("category", changeEvent.target.value)
                  }
                />
              </Field>

              <Field
                id={fieldId("name")}
                label="Event name"
                error={fieldErrors.name}
                className="sm:col-span-2"
              >
                <Input
                  id={fieldId("name")}
                  name="name"
                  value={form.name}
                  required
                  maxLength={200}
                  invalid={Boolean(fieldErrors.name)}
                  aria-describedby={
                    fieldErrors.name ? `${fieldId("name")}-error` : undefined
                  }
                  onChange={(changeEvent) =>
                    setText("name", changeEvent.target.value)
                  }
                />
              </Field>

              <Field
                id={fieldId("venue")}
                label="Venue"
                error={fieldErrors.venue}
                className="sm:col-span-2"
              >
                <Input
                  id={fieldId("venue")}
                  name="venue"
                  value={form.venue}
                  required
                  maxLength={200}
                  invalid={Boolean(fieldErrors.venue)}
                  aria-describedby={
                    fieldErrors.venue ? `${fieldId("venue")}-error` : undefined
                  }
                  onChange={(changeEvent) =>
                    setText("venue", changeEvent.target.value)
                  }
                />
              </Field>

              <Field
                id={fieldId("startsAt")}
                label="Starts at"
                hint="Local time. Stored as an absolute instant."
                error={fieldErrors.startsAt}
              >
                <Input
                  id={fieldId("startsAt")}
                  name="startsAt"
                  type="datetime-local"
                  value={form.startsAt}
                  required
                  invalid={Boolean(fieldErrors.startsAt)}
                  aria-describedby={
                    fieldErrors.startsAt
                      ? `${fieldId("startsAt")}-hint ${fieldId("startsAt")}-error`
                      : `${fieldId("startsAt")}-hint`
                  }
                  onChange={(changeEvent) =>
                    setText("startsAt", changeEvent.target.value)
                  }
                />
              </Field>

              <Field
                id={fieldId("price")}
                label="Ticket price (₹)"
                error={fieldErrors.ticketPriceMinor}
              >
                <Input
                  id={fieldId("price")}
                  name="price"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={form.price}
                  required
                  invalid={Boolean(fieldErrors.ticketPriceMinor)}
                  aria-describedby={
                    fieldErrors.ticketPriceMinor
                      ? `${fieldId("price")}-error`
                      : undefined
                  }
                  onChange={(changeEvent) =>
                    setText("price", changeEvent.target.value)
                  }
                />
              </Field>

              {event ? (
                <div className="grid gap-1.5">
                  <p className="text-[13px] font-bold text-ink">Inventory</p>
                  <p className="rounded-lg border border-dashed border-line bg-sand/40 px-3 py-2 text-[13px] text-muted">
                    Capacity {event.capacity} · {event.seatsAvailable} available
                    — use Add seats to increase inventory.
                  </p>
                </div>
              ) : (
                <Field
                  id={fieldId("capacity")}
                  label="Capacity"
                  error={fieldErrors.capacity}
                >
                  <Input
                    id={fieldId("capacity")}
                    name="capacity"
                    type="number"
                    min={1}
                    max={POSTGRES_INTEGER_MAX}
                    step={1}
                    value={form.capacity}
                    required
                    invalid={Boolean(fieldErrors.capacity)}
                    aria-describedby={
                      fieldErrors.capacity
                        ? `${fieldId("capacity")}-error`
                        : undefined
                    }
                    onChange={(changeEvent) =>
                      setText("capacity", changeEvent.target.value)
                    }
                  />
                </Field>
              )}

              <Field
                id={fieldId("description")}
                label="Description"
                hint={`${form.description.length} / ${EVENT_DESCRIPTION_MAX_LENGTH} characters`}
                error={fieldErrors.description}
                className="sm:col-span-2"
              >
                <textarea
                  id={fieldId("description")}
                  name="description"
                  rows={4}
                  maxLength={EVENT_DESCRIPTION_MAX_LENGTH}
                  value={form.description}
                  aria-invalid={fieldErrors.description ? true : undefined}
                  aria-describedby={
                    fieldErrors.description
                      ? `${fieldId("description")}-hint ${fieldId("description")}-error`
                      : `${fieldId("description")}-hint`
                  }
                  className={TEXTAREA_CLASSES}
                  onChange={(changeEvent) =>
                    setText("description", changeEvent.target.value)
                  }
                />
              </Field>

              <Field
                id={fieldId("coverImageUrl")}
                label="Cover image URL"
                hint="Upload a JPEG, PNG or WebP (max 5 MB), or use a local /path or full https:// URL."
                error={fieldErrors.coverImageUrl}
                className="sm:col-span-2"
              >
                <Input
                  id={fieldId("coverImageUrl")}
                  name="coverImageUrl"
                  value={form.coverImageUrl}
                  maxLength={EVENT_IMAGE_URL_MAX_LENGTH}
                  placeholder="/images/catalog/live-concert.webp"
                  invalid={Boolean(fieldErrors.coverImageUrl)}
                  aria-describedby={
                    fieldErrors.coverImageUrl
                      ? `${fieldId("coverImageUrl")}-hint ${fieldId("coverImageUrl")}-error`
                      : `${fieldId("coverImageUrl")}-hint`
                  }
                  onChange={(changeEvent) => {
                    setCoverFailed(false);
                    setText("coverImageUrl", changeEvent.target.value);
                  }}
                />
                {coverUrl === "" ? null : showCoverPreview ? (
                  <img
                    src={coverUrl}
                    alt=""
                    className="h-28 w-full rounded-lg border border-line bg-sand object-cover"
                    onError={() => setCoverFailed(true)}
                  />
                ) : (
                  <p className="rounded-lg border border-dashed border-line bg-sand/40 px-3 py-2 text-[12px] text-muted">
                    Preview unavailable for this URL.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <ImageUploadButton
                    label="Upload cover"
                    inputLabel="Choose cover image"
                    disabled={pending}
                    onUploaded={acceptCoverUpload}
                    onUploadingChange={trackUpload}
                  />
                  {coverUrl === "" ? null : (
                    <Button
                      variant="ghost"
                      disabled={pending}
                      onClick={() => {
                        setCoverFailed(false);
                        setText("coverImageUrl", "");
                      }}
                    >
                      Clear cover
                    </Button>
                  )}
                </div>
              </Field>

              <div className="grid gap-2 sm:col-span-2">
                <p className="text-[13px] font-bold text-ink">Gallery images</p>
                <p className="text-[12px] text-muted">
                  Up to {EVENT_GALLERY_MAX_IMAGES} images. Upload JPEG, PNG or
                  WebP files (max 5 MB each) or use /images/... and https://
                  URLs. Only images supplied here are shown.
                </p>

                {form.galleryImageUrls.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-line bg-sand/40 px-3 py-2 text-[12px] text-muted">
                    No gallery images yet.
                  </p>
                ) : (
                  <ul className="grid gap-2">
                    {form.galleryImageUrls.map((url, index) => (
                      <li
                        key={`${url}-${index}`}
                        className="flex items-center gap-3 rounded-lg border border-line bg-paper p-2"
                      >
                        <GalleryPreview src={url} />
                        <span className="min-w-0 flex-1 break-all font-mono text-[12px] text-muted">
                          {url}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={`Remove image ${index + 1}`}
                          onClick={() => removeGalleryImage(index)}
                        >
                          Remove
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}

                {form.galleryImageUrls.length >= EVENT_GALLERY_MAX_IMAGES ? (
                  <p className="text-[12px] text-muted">
                    Maximum of {EVENT_GALLERY_MAX_IMAGES} images reached.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-end gap-2">
                      <Field
                        id={fieldId("galleryDraft")}
                        label="Gallery image URL"
                        error={fieldErrors.galleryImageUrls}
                        className="min-w-[min(100%,280px)] flex-1"
                      >
                        <Input
                          id={fieldId("galleryDraft")}
                          name="galleryDraft"
                          value={galleryDraft}
                          placeholder="/images/galleries/theatre/one.webp"
                          invalid={Boolean(fieldErrors.galleryImageUrls)}
                          aria-describedby={
                            fieldErrors.galleryImageUrls
                              ? `${fieldId("galleryDraft")}-error`
                              : undefined
                          }
                          onChange={(changeEvent) => {
                            setGalleryDraft(changeEvent.target.value);
                            clearFieldError("galleryImageUrls");
                          }}
                          onKeyDown={(keyEvent) => {
                            if (keyEvent.key === "Enter") {
                              // Enter belongs to "Add image", never to the
                              // dialog's submit action.
                              keyEvent.preventDefault();
                              addGalleryImage();
                            }
                          }}
                        />
                      </Field>
                      <Button
                        variant="outline"
                        disabled={galleryDraft.trim() === ""}
                        onClick={addGalleryImage}
                      >
                        Add image
                      </Button>
                    </div>
                    <ImageUploadButton
                      label="Upload gallery images"
                      inputLabel="Choose gallery images"
                      multiple
                      maxFiles={EVENT_GALLERY_MAX_IMAGES - form.galleryImageUrls.length}
                      disabled={pending}
                      onUploaded={acceptGalleryUpload}
                      onUploadingChange={trackUpload}
                    />
                  </>
                )}
              </div>

              <Field
                id={fieldId("latitude")}
                label="Latitude"
                hint="Set both coordinates, or leave both blank."
                error={fieldErrors.latitude}
              >
                <Input
                  id={fieldId("latitude")}
                  name="latitude"
                  type="number"
                  inputMode="decimal"
                  min={-90}
                  max={90}
                  step="any"
                  value={form.latitude}
                  invalid={Boolean(fieldErrors.latitude)}
                  aria-describedby={
                    fieldErrors.latitude
                      ? `${fieldId("latitude")}-hint ${fieldId("latitude")}-error`
                      : `${fieldId("latitude")}-hint`
                  }
                  onChange={(changeEvent) =>
                    setText("latitude", changeEvent.target.value)
                  }
                />
              </Field>

              <Field
                id={fieldId("longitude")}
                label="Longitude"
                error={fieldErrors.longitude}
              >
                <Input
                  id={fieldId("longitude")}
                  name="longitude"
                  type="number"
                  inputMode="decimal"
                  min={-180}
                  max={180}
                  step="any"
                  value={form.longitude}
                  invalid={Boolean(fieldErrors.longitude)}
                  aria-describedby={
                    fieldErrors.longitude
                      ? `${fieldId("longitude")}-error`
                      : undefined
                  }
                  onChange={(changeEvent) =>
                    setText("longitude", changeEvent.target.value)
                  }
                />
              </Field>

              <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
                <Button
                  variant="outline"
                  disabled={pending || uploadingCount > 0}
                  onClick={requestClose}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="accent"
                  disabled={pending || uploadingCount > 0}
                >
                  {pending ? pendingLabel : submitLabel}
                </Button>
              </div>
            </form>
          </div>
        ) : null}
      </dialog>
    </>
  );
}

export function CreateEventButton({
  onSaved,
}: {
  onSaved: (event: PublicEvent) => void;
}): React.JSX.Element {
  return <EventForm event={null} onSaved={onSaved} />;
}

export function EditEventButton({
  event,
  onSaved,
}: {
  event: PublicEvent;
  onSaved: (event: PublicEvent) => void;
}): React.JSX.Element {
  return <EventForm event={event} onSaved={onSaved} />;
}
