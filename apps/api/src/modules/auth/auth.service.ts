import type { RegisterInput } from "@app/contracts";
import type { User } from "@prisma/client";
import type { AuthRepository } from "./auth.repository.js";
import type { PasswordHasher } from "./password-hasher.js";

export function createAuthService(
  authRepository: AuthRepository,
  passwordHasher: PasswordHasher,
) {
  return {
    async register(input: RegisterInput): Promise<User> {
      const passwordHash = await passwordHasher.hash(input.password);

      return authRepository.createUser({
        name: input.name,
        email: input.email,
        passwordHash,
      });
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
