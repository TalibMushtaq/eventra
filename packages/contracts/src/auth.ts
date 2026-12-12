import { z } from "zod";

/**
 * Browser-safe auth contracts shared by the API and frontend.
 *
 * Keep this file free of Node-only APIs, Prisma, and secrets.
 */
const nameSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : value),
  z.string().min(1),
);

export const emailSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z.email(),
);

export const passwordSchema = z.string().min(8).max(128);

export const registerSchema = z.strictObject({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

export const publicUserSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().min(1),
  email: z.email(),
  role: z.enum(["USER", "ADMIN"]),
  createdAt: z.iso.datetime(),
});

export const meResponseSchema = z.strictObject({
  user: publicUserSchema,
});

export type PublicUser = z.infer<typeof publicUserSchema>;
export type MeResponse = z.infer<typeof meResponseSchema>;
