import type { LoginInput, RegisterInput } from "@app/contracts";
import type { User } from "@prisma/client";
import type { AuthContext } from "./auth-context.js";
import { InvalidCredentialsError, InvalidSessionError } from "./auth.errors.js";
import type { AuthRepository } from "./auth.repository.js";
import type { PasswordHasher } from "./password-hasher.js";
import { createSessionToken, hashSessionToken, isSessionToken } from "./session-token.js";

const DUMMY_PASSWORD = "invalid-password-placeholder";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export function createAuthService(
  authRepository: AuthRepository,
  passwordHasher: PasswordHasher,
) {
  // Match a real verification even when the email does not exist.
  const dummyPasswordHash = passwordHasher.hash(DUMMY_PASSWORD);
  void dummyPasswordHash.catch(() => undefined);

  return {
    async register(input: RegisterInput): Promise<User> {
      const passwordHash = await passwordHasher.hash(input.password);

      return authRepository.createUser({
        name: input.name,
        email: input.email,
        passwordHash,
      });
    },

    async login(input: LoginInput): Promise<{ user: User; token: string; expiresAt: Date }> {
      const user = await authRepository.findUserByEmail(input.email);
      const passwordHash = user?.passwordHash ?? (await dummyPasswordHash);
      const passwordMatches = await passwordHasher.verify(input.password, passwordHash);

      if (!user || !passwordMatches) {
        throw new InvalidCredentialsError();
      }

      const { token, tokenHash } = createSessionToken();
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
      await authRepository.createSession({
        userId: user.id,
        tokenHash,
        expiresAt,
      });

      // The controller delivers the raw token in a cookie; it stays out of JSON.
      return { user, token, expiresAt };
    },

    async authenticateSession(token: string): Promise<AuthContext> {
      if (!isSessionToken(token)) {
        throw new InvalidSessionError();
      }

      const session = await authRepository.findSessionWithUserByTokenHash(
        hashSessionToken(token),
      );

      if (
        !session ||
        session.revokedAt !== null ||
        session.expiresAt.getTime() <= Date.now()
      ) {
        throw new InvalidSessionError();
      }

      // The included user is read from the database on every request.
      return {
        userId: session.userId,
        role: session.user.role,
        sessionId: session.id,
      };
    },

    async getCurrentUser(userId: string): Promise<User> {
      const user = await authRepository.findUserById(userId);

      if (!user) {
        throw new InvalidSessionError();
      }

      return user;
    },

    async revokeSession(sessionId: string): Promise<void> {
      await authRepository.revokeSession(sessionId, new Date());
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
