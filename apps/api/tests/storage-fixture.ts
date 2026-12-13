/**
 * In-memory object store for API tests.
 *
 * Upload and media routes must not reach the real S3/MinIO service during the
 * serial test suite: the bucket is shared with manual verification and tests
 * would race each other over its contents. The fixture records exactly what
 * the service wrote so assertions can cover keys, bytes and content types.
 */
export interface MemoryStorageObject {
  body: Buffer;
  contentType: string;
  lastModified: Date;
}

export interface MemoryStorage {
  objects: Map<string, MemoryStorageObject>;
  failPut: Error | null;
  failGet: Error | null;
  failList: Error | null;
  putObject(input: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<void>;
  getObject(key: string): Promise<MemoryStorageObject | null>;
  deleteObject(key: string): Promise<void>;
  listObjects(prefix?: string): Promise<
    Array<{ key: string; lastModified: Date; size: number }>
  >;
}

export function createMemoryStorage(): MemoryStorage {
  const objects = new Map<string, MemoryStorageObject>();

  return {
    objects,
    failPut: null,
    failGet: null,
    failList: null,

    async putObject({ key, body, contentType }) {
      if (this.failPut) {
        throw this.failPut;
      }

      objects.set(key, { body, contentType, lastModified: new Date() });
    },

    async getObject(key) {
      if (this.failGet) {
        throw this.failGet;
      }

      return objects.get(key) ?? null;
    },

    async deleteObject(key) {
      objects.delete(key);
    },

    async listObjects(prefix = "") {
      if (this.failList) {
        throw this.failList;
      }

      return [...objects.entries()]
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, value]) => ({
          key,
          lastModified: value.lastModified,
          size: value.body.length,
        }));
    },
  };
}

// Real magic bytes are enough for the signature check; the rest of the payload
// stays small so the suite does not carry multi-megabyte fixtures.
export const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52,
]);

export const JPEG_BYTES = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x00, 0xff, 0xd9,
]);

export const WEBP_BYTES = Buffer.concat([
  Buffer.from("RIFF", "ascii"),
  Buffer.from([0x1a, 0x00, 0x00, 0x00]),
  Buffer.from("WEBPVP8 ", "ascii"),
  Buffer.from([0x0e, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
]);

export const SVG_BYTES = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
  "utf8",
);
