import { z } from "zod";

const POSTGRES_PROTOCOLS = new Set(["postgres:", "postgresql:"]);
const OWASP_ARGON2_MEMORY_KIB = 19456;
const OWASP_ARGON2_TIME_COST = 2;
const PUBLIC_PATH_PATTERN = /^\/(?!\/)[A-Za-z0-9._~/-]*$/;

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z
      .string()
      .min(1, "DATABASE_URL is required")
      .refine((value) => {
        try {
          return POSTGRES_PROTOCOLS.has(new URL(value).protocol);
        } catch {
          return false;
        }
      }, "DATABASE_URL must be a valid postgres:// or postgresql:// URL"),
    ARGON2_MEMORY_KIB: z.coerce.number().int().min(1024).default(OWASP_ARGON2_MEMORY_KIB),
    ARGON2_TIME_COST: z.coerce.number().int().min(1).default(OWASP_ARGON2_TIME_COST),
    ARGON2_PARALLELISM: z.coerce.number().int().min(1).default(1),
    TRUSTED_ORIGINS: z
      .string()
      .default("http://localhost:5173")
      .transform((value) =>
        value
          .split(",")
          .map((origin) => origin.trim().replace(/\/$/, ""))
          .filter(Boolean),
      )
      .pipe(z.array(z.url()).min(1)),
    LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(5),
    LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(900_000),
    // S3-compatible object storage. The defaults match docker-compose.yml so a
    // fresh checkout works locally; production must set these explicitly.
    STORAGE_ENDPOINT: z.url().default("http://localhost:9000"),
    STORAGE_REGION: z.string().min(1).default("us-east-1"),
    STORAGE_BUCKET: z.string().min(1).max(63).default("event-media"),
    STORAGE_ACCESS_KEY_ID: z.string().min(1).default("minioadmin"),
    STORAGE_SECRET_ACCESS_KEY: z.string().min(1).default("minioadmin"),
    // MinIO and most local gateways need path-style addressing; AWS S3 and R2
    // can set this to false to use virtual-hosted buckets.
    STORAGE_FORCE_PATH_STYLE: z
      .enum(["true", "false"])
      .default("true")
      .transform((value) => value === "true"),
    // The public URL prefix is application-relative so the database never
    // stores a provider endpoint or a localhost-specific MinIO URL.
    STORAGE_PUBLIC_PATH: z
      .string()
      .regex(PUBLIC_PATH_PATTERN, "must be an application-relative path")
      .refine(
        (value) =>
          !value
            .split("/")
            .some((segment) => segment === "." || segment === ".."),
        "must not contain traversal segments",
      )
      .default("/api/media"),
  })
  .superRefine((value, ctx) => {
    // Production must not silently downgrade below the OWASP Argon2id baseline.
    if (value.NODE_ENV !== "production") {
      return;
    }

    if (value.ARGON2_MEMORY_KIB < OWASP_ARGON2_MEMORY_KIB) {
      ctx.addIssue({
        code: "custom",
        path: ["ARGON2_MEMORY_KIB"],
        message: `must be at least ${OWASP_ARGON2_MEMORY_KIB} KiB in production`,
      });
    }

    if (value.ARGON2_TIME_COST < OWASP_ARGON2_TIME_COST) {
      ctx.addIssue({
        code: "custom",
        path: ["ARGON2_TIME_COST"],
        message: `must be at least ${OWASP_ARGON2_TIME_COST} in production`,
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/**
 * Parse API environment variables once at the process boundary so a bad
 * configuration fails before the server binds a port or opens DB connections.
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "environment"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid API environment configuration:\n${details}`);
  }

  // Local defaults are fine for development, but production must be explicit.
  if (parsed.data.NODE_ENV === "production") {
    if (!source.TRUSTED_ORIGINS) {
      throw new Error(
        "Invalid API environment configuration:\n  - TRUSTED_ORIGINS: must be set in production",
      );
    }

    // Never let a production deployment silently fall back to the local
    // minioadmin account or a developer's localhost bucket.
    const requiredStorageSettings = [
      "STORAGE_ENDPOINT",
      "STORAGE_BUCKET",
      "STORAGE_ACCESS_KEY_ID",
      "STORAGE_SECRET_ACCESS_KEY",
    ] as const;

    for (const setting of requiredStorageSettings) {
      if (!source[setting]) {
        throw new Error(
          `Invalid API environment configuration:\n  - ${setting}: must be set in production`,
        );
      }
    }

    // The example file is a local bootstrap, not a production credential set.
    if (
      parsed.data.STORAGE_ACCESS_KEY_ID === "minioadmin" ||
      parsed.data.STORAGE_SECRET_ACCESS_KEY === "minioadmin"
    ) {
      throw new Error(
        "Invalid API environment configuration:\n  - STORAGE_ACCESS_KEY_ID and STORAGE_SECRET_ACCESS_KEY must not use the local minioadmin defaults in production",
      );
    }

    // A remote endpoint carries signed requests and image bytes; do not send
    // them in clear text. Loopback stays usable for a local production build.
    const storageUrl = new URL(parsed.data.STORAGE_ENDPOINT);
    const loopback = new Set(["localhost", "127.0.0.1", "::1"]);

    if (storageUrl.protocol !== "https:" && !loopback.has(storageUrl.hostname)) {
      throw new Error(
        "Invalid API environment configuration:\n  - STORAGE_ENDPOINT: must use https for a non-loopback host in production",
      );
    }
  }

  return parsed.data;
}

// Importing this module is the fail-fast boundary for the running API.
export const env = loadEnv();
