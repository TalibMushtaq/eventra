import { z } from "zod";

/**
 * Browser-safe registration contract shared by the API and frontend.
 *
 * Keep this file free of Node-only APIs, Prisma, and secrets.
 */
export const registerSchema = z.strictObject({
  name: z.preprocess(
    (value) => (typeof value === "string" ? value.trim() : value),
    z.string().min(1),
  ),
  email: z.preprocess(
    (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
    z.email(),
  ),
  password: z.string().min(8).max(128),
});

export type RegisterInput = z.infer<typeof registerSchema>;
