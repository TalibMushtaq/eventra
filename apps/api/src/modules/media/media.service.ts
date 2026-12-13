import { randomUUID } from "node:crypto";
import { detectImageType } from "./media-image.js";
import {
  InvalidImageTypeError,
  MediaNotFoundError,
  UnsupportedImageTypeError,
} from "./media.errors.js";
import { mediaUrlForKey } from "./media-key.js";
import {
  StorageUnavailableError,
  type StorageAdapter,
  type StoredObject,
} from "../storage/storage.js";

export interface UploadedFile {
  buffer: Buffer;
  mimetype: string;
}

export function createMediaService(storage: StorageAdapter, publicPath: string) {
  return {
    /**
     * Validate and persist one image, returning the URL the event contract can
     * store. A fresh UUID key makes repeated filenames harmless.
     */
    async uploadImage(file: UploadedFile): Promise<{ url: string }> {
      const detected = detectImageType(file.buffer);

      if (!detected) {
        throw new UnsupportedImageTypeError();
      }

      // Both halves must agree: a real PNG uploaded as image/jpeg is a broken
      // client or a disguised payload, not a file we should serve as JPEG.
      if (file.mimetype !== detected.mimeType) {
        throw new InvalidImageTypeError();
      }

      const key = `event-${randomUUID()}.${detected.extension}`;

      try {
        await storage.putObject({
          key,
          body: file.buffer,
          contentType: detected.mimeType,
        });
      } catch (error) {
        // Adapters already use this error type; wrapping again keeps a custom
        // test double or a future provider from leaking its driver message.
        throw new StorageUnavailableError({ cause: error });
      }

      return { url: mediaUrlForKey(key, publicPath) };
    },

    async readImage(key: string): Promise<StoredObject> {
      let object: StoredObject | null;

      try {
        object = await storage.getObject(key);
      } catch (error) {
        throw new StorageUnavailableError({ cause: error });
      }

      if (!object) {
        throw new MediaNotFoundError();
      }

      return object;
    },
  };
}

export type MediaService = ReturnType<typeof createMediaService>;
