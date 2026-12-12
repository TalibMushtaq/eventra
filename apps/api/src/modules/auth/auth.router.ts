import { Prisma, type User } from "@prisma/client";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../prisma.js";

const PASSWORD_HASH_ROUNDS = 12;

const registerSchema = z.strictObject({
  name: z.preprocess(
    (value) => (typeof value === "string" ? value.trim() : value),
    z.string().min(1),
  ),
  email: z.preprocess(
    (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
    z.email(),
  ),
  password: z.string().min(8),
});

function toPublicUser(user: User) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export const authRouter = Router();

authRouter.post("/register", async (request, response) => {
  const parsed = registerSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: { code: "VALIDATION_ERROR", message: "Invalid registration details." },
    });
    return;
  }

  const { name, email, password } = parsed.data;
  const passwordHash = await bcrypt.hash(password, PASSWORD_HASH_ROUNDS);

  try {
    const user = await prisma.user.create({
      data: { name, email, passwordHash },
    });

    response.status(201).json({ user: toPublicUser(user) });
  } catch (error) {
    // The unique index is the final authority for concurrent registrations.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      response.status(409).json({
        error: {
          code: "EMAIL_IN_USE",
          message: "An account with that email already exists.",
        },
      });
      return;
    }

    throw error;
  }
});
