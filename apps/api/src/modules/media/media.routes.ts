import { EVENT_IMAGE_MAX_BYTES } from "@app/contracts";
import { Router, type RequestHandler } from "express";
import multer from "multer";
import { AppError } from "../../errors/app-error.js";
import { requireAdmin } from "../auth/admin.middleware.js";
import type { MediaController } from "./media.controller.js";

/**
 * Everything stays in memory only for the duration of the request. The size
 * limit is the first line of defence; signature validation happens in the
 * service after Multer has assembled the buffer.
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: EVENT_IMAGE_MAX_BYTES,
    files: 1,
  },
});

/**
 * Wrap Multer so its errors use the API's error envelope.
 *
 * Express would otherwise turn LIMIT_FILE_SIZE into a generic 500, and the
 * multipart parser's raw messages are not part of the public contract.
 */
const uploadSingleImage: RequestHandler = (request, response, next) => {
  upload.single("file")(request, response, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        next(
          AppError.payloadTooLarge(
            "FILE_TOO_LARGE",
            "Images must be 5 MB or smaller.",
          ),
        );
        return;
      }

      next(
        AppError.badRequest(
          "INVALID_UPLOAD",
          "The image upload could not be processed.",
        ),
      );
      return;
    }

    next(error);
  });
};

export function createMediaRouter(
  controller: MediaController,
  authenticationMiddleware: RequestHandler,
): Router {
  const router = Router();

  // Uploads are admin-only; reads are public because the URL itself is the
  // stable event media reference and contains no credentials or private data.
  router.post(
    "/",
    authenticationMiddleware,
    requireAdmin,
    uploadSingleImage,
    controller.upload,
  );
  router.get("/:key", controller.read);

  return router;
}
