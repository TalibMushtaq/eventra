import type { User } from "@prisma/client";
import type { AuthRepository } from "./auth.repository.js";
import type { PasswordHasher } from "./password-hasher.js";

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
}

export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async register(input: RegisterUserInput): Promise<User> {
    const passwordHash = await this.passwordHasher.hash(input.password);

    return this.authRepository.createUser({
      name: input.name,
      email: input.email,
      passwordHash,
    });
  }
}
