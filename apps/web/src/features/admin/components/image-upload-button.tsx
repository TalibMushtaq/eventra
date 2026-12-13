import { useRef, useState } from "react";
import type * as React from "react";
import { EVENT_IMAGE_MIME_TYPES } from "@app/contracts";
import { Link } from "react-router-dom";
import { Button } from "../../../components/ui";
import { ApiError, api } from "../../../lib/api";

/**
 * One upload control for both the cover and the gallery.
 *
 * The server remains the authority on type and size, so the input does not
 * pre-filter files: an invalid choice must still produce the API's real error
 * in the admin form. The `accept` attribute only guides the file picker.
 */
interface ImageUploadButtonProps {
  label: string;
  inputLabel: string;
  multiple?: boolean;
  /** Maximum files accepted in one selection; the parent controls remaining slots. */
  maxFiles?: number;
  disabled?: boolean;
  onUploaded: (url: string) => void;
  /** Lets the dialog block saving and closing while bytes are in flight. */
  onUploadingChange?: (uploading: boolean) => void;
}

interface UploadState {
  current: number;
  total: number;
  percent: number;
}

function uploadErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "We could not upload that image.";
  }

  if (error.code === "FILE_TOO_LARGE" || error.status === 413) {
    return "Images must be 5 MB or smaller.";
  }

  if (error.code === "UNSUPPORTED_FILE_TYPE" || error.status === 415) {
    return "Use a JPEG, PNG or WebP image.";
  }

  if (error.code === "INVALID_FILE_TYPE") {
    return "The file contents do not match the declared image type.";
  }

  if (error.code === "FILE_REQUIRED") {
    return "Choose an image to upload.";
  }

  if (error.status === 0) {
    return "Cannot reach the server. Check your connection and try again.";
  }

  if (error.status === 401) {
    return "Your session has ended. Sign in again to upload images.";
  }

  if (error.status === 403) {
    return "You do not have access to upload images.";
  }

  if (error.status >= 500) {
    return "Image storage is unavailable. Try again.";
  }

  return "We could not upload that image.";
}

export function ImageUploadButton({
  label,
  inputLabel,
  multiple = false,
  maxFiles = 1,
  disabled = false,
  onUploaded,
  onUploadingChange,
}: ImageUploadButtonProps): React.JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null);
  // A file picker can deliver a second change before React repaints disabled.
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState<UploadState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  async function handleFiles(files: File[]): Promise<void> {
    if (files.length === 0) {
      return;
    }

    setError(null);
    setSessionExpired(false);

    if (files.length > maxFiles) {
      setError(
        `You can add ${maxFiles} more image${maxFiles === 1 ? "" : "s"}.`,
      );
      return;
    }

    if (inFlight.current) {
      return;
    }

    inFlight.current = true;
    setPending(true);
    onUploadingChange?.(true);

    let uploaded = 0;

    try {
      for (const [index, file] of files.entries()) {
        setProgress({ current: index + 1, total: files.length, percent: 0 });

        const response = await api.media.upload(file, {
          onProgress: ({ percent }) =>
            setProgress({
              current: index + 1,
              total: files.length,
              percent,
            }),
        });

        uploaded += 1;
        onUploaded(response.image.url);
      }

      setProgress(null);
    } catch (uploadError) {
      const message = uploadErrorMessage(uploadError);
      setProgress(null);
      setError(
        uploaded > 0
          ? `Uploaded ${uploaded} of ${files.length} images. ${message}`
          : message,
      );
      setSessionExpired(
        uploadError instanceof ApiError && uploadError.status === 401,
      );
    } finally {
      inFlight.current = false;
      setPending(false);
      onUploadingChange?.(false);
    }
  }

  return (
    <div className="grid gap-1.5" aria-busy={pending}>
      <input
        ref={inputRef}
        type="file"
        accept={EVENT_IMAGE_MIME_TYPES.join(",")}
        multiple={multiple}
        disabled={disabled || pending}
        aria-label={inputLabel}
        className="sr-only"
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          // Reset immediately so choosing the same filename again still fires
          // a change event; identical names get different server keys.
          event.currentTarget.value = "";
          void handleFiles(files);
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          disabled={disabled || pending}
          onClick={() => inputRef.current?.click()}
        >
          {pending ? "Uploading…" : label}
        </Button>

        {progress ? (
          <progress
            aria-label={`${label} progress`}
            max={100}
            value={progress.percent}
            className="h-1.5 w-40 overflow-hidden rounded-full accent-orange"
          />
        ) : null}
      </div>

      {progress ? (
        <p role="status" className="text-[12px] text-muted">
          Uploading {progress.current} of {progress.total}… {progress.percent}%
        </p>
      ) : null}

      {error ? (
        <div role="alert" className="grid gap-1 text-[12px] font-bold text-burnt">
          <p>{error}</p>
          {sessionExpired ? (
            <Link
              to="/login"
              // The cached auth provider would bounce straight back, so a
              // session error needs a fresh document.
              reloadDocument
              discover="none"
              className="w-fit text-ink underline decoration-2 underline-offset-2"
            >
              Sign in
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
