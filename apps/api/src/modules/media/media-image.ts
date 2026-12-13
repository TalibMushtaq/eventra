import { EVENT_IMAGE_MIME_TYPES } from "@app/contracts";

export type SupportedImageMimeType = (typeof EVENT_IMAGE_MIME_TYPES)[number];

export interface DetectedImage {
  mimeType: SupportedImageMimeType;
  extension: "jpg" | "png" | "webp";
}

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(buffer: Buffer, signature: readonly number[]): boolean {
  if (buffer.length < signature.length) {
    return false;
  }

  return signature.every((byte, index) => buffer[index] === byte);
}

function isWebp(buffer: Buffer): boolean {
  // RIFF container with a WEBP fourcc; checking both stops a plain WAV file
  // from being accepted just because it starts with RIFF.
  return (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  );
}

/**
 * Detect an allowed image from its bytes.
 *
 * The client-declared MIME type is never trusted on its own: SVG and HTML can
 * both claim to be images, so the signature decides whether the payload is a
 * real JPEG, PNG or WebP. SVG is intentionally absent.
 */
export function detectImageType(buffer: Buffer): DetectedImage | null {
  if (startsWith(buffer, PNG_SIGNATURE)) {
    return { mimeType: "image/png", extension: "png" };
  }

  if (startsWith(buffer, JPEG_SIGNATURE)) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }

  if (isWebp(buffer)) {
    return { mimeType: "image/webp", extension: "webp" };
  }

  return null;
}
