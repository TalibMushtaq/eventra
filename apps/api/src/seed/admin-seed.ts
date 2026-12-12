import { emailSchema, passwordSchema } from "@app/contracts";
import { Prisma, type PrismaClient } from "@prisma/client";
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

  try {
    const user = await db.user.create({
      data: {
        name: "Admin",
        email: input.ADMIN_EMAIL,
        passwordHash,
        role: "ADMIN",
      },
    });

    return { status: "created", userId: user.id };
  } catch (error) {
    // Another seed won the race. Re-read the winner and never promote a USER.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const winner = await db.user.findUnique({
        where: { email: input.ADMIN_EMAIL },
      });

      if (winner?.role === "ADMIN") {
        return { status: "unchanged", userId: winner.id };
      }

      if (winner) {
        throw new AdminSeedCollisionError();
      }
    }

    throw error;
  }
}

export function formatAdminSeedResult(result: AdminSeedResult, email: string): string {
  return result.status === "created"
    ? `Created admin account for ${email}.`
    : `Admin account for ${email} already exists; unchanged.`;
}
