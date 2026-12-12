import { emailSchema, passwordSchema } from "@app/contracts";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { PasswordHasher } from "../modules/auth/password-hasher.js";

export const adminSeedEnvSchema = z.strictObject({
  ADMIN_EMAIL: emailSchema,
  ADMIN_PASSWORD: passwordSchema,
});

export type AdminSeedInput = z.infer<typeof adminSeedEnvSchema>;

export interface SeedAdminDependencies {
  db: PrismaClient;
  passwordHasher: PasswordHasher;
}

export type AdminSeedResult =
  | { status: "created"; userId: string }
  | { status: "unchanged"; userId: string };

export class AdminSeedConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminSeedConfigError";
  }
}

export class AdminSeedCollisionError extends Error {
  constructor() {
    super("An account with the admin email already exists as a non-admin user.");
    this.name = "AdminSeedCollisionError";
  }
}

export function parseAdminSeedEnv(source: NodeJS.ProcessEnv = process.env): AdminSeedInput {
  const parsed = adminSeedEnvSchema.safeParse({
    ADMIN_EMAIL: source.ADMIN_EMAIL,
    ADMIN_PASSWORD: source.ADMIN_PASSWORD,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new AdminSeedConfigError(`Invalid admin seed environment:\n${details}`);
  }

  return parsed.data;
}

export async function seedAdmin(
  { db, passwordHasher }: SeedAdminDependencies,
  input: AdminSeedInput,
): Promise<AdminSeedResult> {
  const existing = await db.user.findUnique({ where: { email: input.ADMIN_EMAIL } });

  if (existing) {
    if (existing.role !== "ADMIN") {
      throw new AdminSeedCollisionError();
    }

    return { status: "unchanged", userId: existing.id };
  }

  const passwordHash = await passwordHasher.hash(input.ADMIN_PASSWORD);
  const user = await db.user.create({
    data: {
      name: "Admin",
      email: input.ADMIN_EMAIL,
      passwordHash,
      role: "ADMIN",
    },
  });

  return { status: "created", userId: user.id };
}

export function formatAdminSeedResult(result: AdminSeedResult, email: string): string {
  return result.status === "created"
    ? `Created admin account for ${email}.`
    : `Admin account for ${email} already exists; unchanged.`;
}
