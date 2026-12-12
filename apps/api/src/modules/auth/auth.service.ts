import type { LoginInput, RegisterInput } from "@app/contracts";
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

    async login(input: LoginInput): Promise<User> {
      const user = await authRepository.findUserByEmail(input.email);
      const passwordMatches =
        user !== null && (await passwordHasher.verify(input.password, user.passwordHash));

      if (!user || !passwordMatches) {
        throw new Error("Invalid credentials");
      }

      return user;
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
