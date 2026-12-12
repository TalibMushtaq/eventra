import { Prisma, type PrismaClient, type User } from "@prisma/client";
import type { PasswordHasher } from "./password-hasher.js";

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
}

export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super("An account with that email already exists.");
    this.name = "EmailAlreadyRegisteredError";
  }
}

export class AuthService {
  constructor(
    private readonly db: PrismaClient,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async register(input: RegisterUserInput): Promise<User> {
    const passwordHash = await this.passwordHasher.hash(input.password);

    try {
      return await this.db.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
        },
      });
    } catch (error) {
      // The unique index is the final authority for concurrent registrations.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new EmailAlreadyRegisteredError();
      }

      throw error;
    }
  }
}
