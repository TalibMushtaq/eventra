import { imageUploadResponseSchema } from "@app/contracts";
import type { ImageUploadResponse } from "@app/contracts";
import { apiErrorFromPayload } from "./client.ts";
import { ApiError } from "./errors.ts";

export interface UploadProgress {
  loaded: number;
  total: number;
  percent: number;
}

export interface UploadImageOptions {
  onProgress?: (progress: UploadProgress) => void;
}

/**
 * Upload one image with browser-visible progress.
 *
 * `fetch` still has no portable upload-progress event, so this one call uses
 * XMLHttpRequest. Everything else in the API client stays on `fetch`; the
 * response is still validated with the shared contract and failures still
 * become `ApiError`, so feature code has one error model.
 */
export function uploadImage(
  file: File,
  options: UploadImageOptions = {},
): Promise<ImageUploadResponse> {
  return new Promise<ImageUploadResponse>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/media");
    request.withCredentials = true;
    request.responseType = "json";
    // Let the browser set the multipart boundary; setting Content-Type here
    // would break the parser.
    request.setRequestHeader("Accept", "application/json");

    request.upload.addEventListener("progress", (event) => {
      if (!event.lengthComputable || event.total <= 0) {
        return;
      }

      options.onProgress?.({
        loaded: event.loaded,
        total: event.total,
        percent: Math.min(100, Math.round((event.loaded / event.total) * 100)),
      });
    });

    request.addEventListener("load", () => {
      const payload: unknown = request.response;

      if (request.status >= 200 && request.status < 300) {
        const parsed = imageUploadResponseSchema.safeParse(payload);

        if (!parsed.success) {
          reject(
            new ApiError(
              request.status,
              "INVALID_RESPONSE",
              "Received an invalid response.",
            ),
          );
          return;
        }

        resolve(parsed.data);
        return;
      }

      reject(apiErrorFromPayload(request.status, payload));
    });

    request.addEventListener("error", () => {
      reject(new ApiError(0, "NETWORK_ERROR", "Unable to reach the server."));
    });

    request.addEventListener("abort", () => {
      reject(new ApiError(0, "NETWORK_ERROR", "Unable to reach the server."));
    });

    const body = new FormData();
    // The API accepts exactly one file under this field name.
    body.append("file", file);
    request.send(body);
  });
}
