import { z } from "zod";

const POSTGRES_PROTOCOLS = new Set(["postgres:", "postgresql:"]);

const envSchema = z.object({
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
  return parsed.data;
}

// Importing this module is the fail-fast boundary for the running API.
export const env = loadEnv();
