/**
 * Provider-neutral object storage boundary.
 *
 * The API and its tests depend on this interface rather than the S3 client, so
 * a deployment can move from local MinIO to AWS S3, Cloudflare R2 or another
 * S3-compatible service by changing configuration. Only the adapter imports
 * provider-specific packages.
 */
export interface PutObjectInput {
  key: string;
  body: Buffer;
  contentType: string;
}

export interface StoredObject {
  body: Buffer;
  contentType: string;
}

export interface StoredObjectSummary {
  key: string;
  /**
   * Missing when the provider does not report a modification time. Cleanup
   * treats that as "cannot prove it is old enough to delete".
   */
  lastModified: Date | null;
  size?: number;
}

export interface StorageAdapter {
  putObject(input: PutObjectInput): Promise<void>;
  getObject(key: string): Promise<StoredObject | null>;
  deleteObject(key: string): Promise<void>;
  listObjects(prefix?: string): Promise<StoredObjectSummary[]>;
}

/**
 * Raised by adapters when the object store cannot be reached or rejects the
 * operation. Controllers translate it to a sanitized 502 so provider hosts,
 * credentials and driver messages never reach the browser.
 */
export class StorageUnavailableError extends Error {
  constructor(options?: { cause?: unknown }) {
    super("Image storage is unavailable.", options);
    this.name = "StorageUnavailableError";
  }
}
