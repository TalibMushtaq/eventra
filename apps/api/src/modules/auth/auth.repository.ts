import { Prisma, type PrismaClient, type User } from "@prisma/client";
import { AppError } from "../../errors/app-error.js";

export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
}

export class AuthRepository {
  constructor(private readonly db: PrismaClient) {}

  async createUser(data: CreateUserData): Promise<User> {
    try {
      return await this.db.user.create({ data });
    } catch (error) {
      // Preserve the auth-specific conflict code; other constraints fall
      // through to the central Prisma error mapping.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw AppError.conflict("EMAIL_IN_USE", "An account with that email already exists.");
      }

      throw error;
    }
  }
}
