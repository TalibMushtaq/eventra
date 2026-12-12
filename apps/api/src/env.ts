import { z } from "zod";

const POSTGRES_PROTOCOLS = new Set(["postgres:", "postgresql:"]);
const OWASP_ARGON2_MEMORY_KIB = 19456;
const OWASP_ARGON2_TIME_COST = 2;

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
  if (parsed.data.NODE_ENV === "production" && !source.TRUSTED_ORIGINS) {
    throw new Error(
      "Invalid API environment configuration:\n  - TRUSTED_ORIGINS: must be set in production",
    );
  }

  return parsed.data;
}

// Importing this module is the fail-fast boundary for the running API.
export const env = loadEnv();
