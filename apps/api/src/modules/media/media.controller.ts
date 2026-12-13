import type { Request, Response } from "express";
import { AppError } from "../../errors/app-error.js";
import {
  InvalidImageTypeError,
  MediaNotFoundError,
  UnsupportedImageTypeError,
} from "./media.errors.js";
import { isMediaKey } from "./media-key.js";
import type { MediaService } from "./media.service.js";
import { StorageUnavailableError } from "../storage/storage.js";

/**
 * Translate media failures once so every handler answers consistently.
 * Provider messages are never forwarded; the controller only knows the
 * sanitized storage error.
 */
function translateMediaError(error: unknown): never {
  if (error instanceof UnsupportedImageTypeError) {
    throw AppError.unsupportedMediaType("UNSUPPORTED_FILE_TYPE", error.message);
  }

  if (error instanceof InvalidImageTypeError) {
    throw AppError.badRequest("INVALID_FILE_TYPE", error.message);
  }

  if (error instanceof MediaNotFoundError) {
    throw AppError.notFound("NOT_FOUND", error.message);
  }

  if (error instanceof StorageUnavailableError) {
    throw AppError.badGateway(
      "STORAGE_UNAVAILABLE",
      "Image storage is unavailable.",
    );
  }

  throw error;
}

export function createMediaController(mediaService: MediaService) {
  return {
    async upload(request: Request, response: Response): Promise<void> {
      const file = request.file;

      if (!file) {
        throw AppError.badRequest("FILE_REQUIRED", "Choose an image to upload.");
      }

      try {
        const image = await mediaService.uploadImage({
          buffer: file.buffer,
          mimetype: file.mimetype,
        });

        response.status(201).json({ image });
      } catch (error) {
        translateMediaError(error);
      }
    },

    async read(request: Request, response: Response): Promise<void> {
      const key = request.params.key;

      if (typeof key !== "string" || !isMediaKey(key)) {
        throw AppError.badRequest("VALIDATION_ERROR", "Invalid image key.");
      }

      try {
        const object = await mediaService.readImage(key);

        // Upload keys are unique forever, so the bytes never change under the
        // same URL and can be cached aggressively.
        response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        response.type(object.contentType).send(object.body);
      } catch (error) {
        translateMediaError(error);
      }
    },
  };
}

export type MediaController = ReturnType<typeof createMediaController>;
