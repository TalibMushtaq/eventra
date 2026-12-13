import { Prisma, type PrismaClient, type User } from "@prisma/client";
import { EmailAlreadyRegisteredError } from "./auth.errors.js";

export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
}

export interface CreateSessionData {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export function createAuthRepository(db: PrismaClient) {
  return {
    async createUser(data: CreateUserData): Promise<User> {
      try {
        return await db.user.create({ data });
      } catch (error) {
        // Keep HTTP concerns out of persistence: translate the unique violation
        // into a domain error for the controller to map.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new EmailAlreadyRegisteredError();
        }

        throw error;
      }
    },

    async findUserByEmail(email: string): Promise<User | null> {
      return db.user.findUnique({ where: { email } });
    },

    async createSession(data: CreateSessionData): Promise<void> {
      await db.session.create({ data });
    },

    async findSessionWithUserByTokenHash(tokenHash: string) {
      return db.session.findUnique({
        where: { tokenHash },
        include: { user: true },
      });
    },

    async findUserById(id: string): Promise<User | null> {
      return db.user.findUnique({ where: { id } });
    },

    async revokeSession(id: string, revokedAt: Date): Promise<void> {
      // Cleanup can remove an expired session between authentication and
      // logout, so revoking an absent row is a no-op instead of a 404.
      await db.session.updateMany({
        where: { id },
        data: { revokedAt },
      });
    },

    async deleteExpiredSessions(now: Date): Promise<number> {
      const result = await db.session.deleteMany({
        where: { expiresAt: { lte: now } },
      });

      return result.count;
    },
  };
}

export type AuthRepository = ReturnType<typeof createAuthRepository>;
