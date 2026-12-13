import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  StorageUnavailableError,
  type StorageAdapter,
  type StoredObject,
  type StoredObjectSummary,
} from "./storage.js";

export interface S3StorageConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}

function isMissingObject(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const candidate = error as {
    name?: string;
    $metadata?: { httpStatusCode?: number };
  };

  return (
    candidate.name === "NoSuchKey" ||
    candidate.name === "NotFound" ||
    candidate.$metadata?.httpStatusCode === 404
  );
}

/**
 * S3-compatible adapter.
 *
 * `endpoint`, `forcePathStyle` and the explicit credentials are what make the
 * same implementation work against MinIO locally and S3/R2 in another
 * environment. Keeping one reused client also lets the SDK pool connections.
 */
export function createS3Storage(config: S3StorageConfig): StorageAdapter {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });

  return {
    async putObject({ key, body, contentType }) {
      try {
        await client.send(
          new PutObjectCommand({
            Bucket: config.bucket,
            Key: key,
            Body: body,
            ContentType: contentType,
            // Uploaded keys are immutable, so a long-lived cache is safe.
            CacheControl: "public, max-age=31536000, immutable",
          }),
        );
      } catch (error) {
        throw new StorageUnavailableError({ cause: error });
      }
    },

    async getObject(key): Promise<StoredObject | null> {
      try {
        const response = await client.send(
          new GetObjectCommand({ Bucket: config.bucket, Key: key }),
        );

        if (!response.Body) {
          return null;
        }

        // Buffer the object: uploads are capped at 5 MB, and a buffer avoids
        // leaking an unconsumed SDK stream when the response is aborted.
        const body = Buffer.from(await response.Body.transformToByteArray());

        return {
          body,
          contentType: response.ContentType ?? "application/octet-stream",
        };
      } catch (error) {
        if (isMissingObject(error)) {
          return null;
        }

        throw new StorageUnavailableError({ cause: error });
      }
    },

    async deleteObject(key) {
      try {
        await client.send(
          new DeleteObjectCommand({ Bucket: config.bucket, Key: key }),
        );
      } catch (error) {
        throw new StorageUnavailableError({ cause: error });
      }
    },

    async listObjects(prefix = ""): Promise<StoredObjectSummary[]> {
      const objects: StoredObjectSummary[] = [];
      let continuationToken: string | undefined;

      try {
        do {
          const page = await client.send(
            new ListObjectsV2Command({
              Bucket: config.bucket,
              Prefix: prefix,
              ContinuationToken: continuationToken,
            }),
          );

          for (const item of page.Contents ?? []) {
            if (!item.Key) {
              continue;
            }

            objects.push({
              key: item.Key,
              lastModified: item.LastModified ?? null,
              size: item.Size,
            });
          }

          // S3 returns at most 1000 keys per page; follow every page so the
          // cleanup command cannot mistake a truncated listing for a complete
          // reference set.
          continuationToken = page.IsTruncated
            ? page.NextContinuationToken
            : undefined;
        } while (continuationToken);
      } catch (error) {
        throw new StorageUnavailableError({ cause: error });
      }

      return objects;
    },
  };
}
