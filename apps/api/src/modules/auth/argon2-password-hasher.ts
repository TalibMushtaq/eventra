import argon2 from "argon2";
import type { PasswordHasher } from "./password-hasher.js";

export interface Argon2Config {
  ARGON2_MEMORY_KIB: number;
  ARGON2_TIME_COST: number;
  ARGON2_PARALLELISM: number;
}

export function createArgon2PasswordHasher(config: Argon2Config): PasswordHasher {
  return {
    hash: (password) =>
      argon2.hash(password, {
        type: argon2.argon2id,
        memoryCost: config.ARGON2_MEMORY_KIB,
        timeCost: config.ARGON2_TIME_COST,
        parallelism: config.ARGON2_PARALLELISM,
      }),
    async verify(password, hash) {
      try {
        return await argon2.verify(hash, password);
      } catch {
        // A malformed or foreign digest is a failed login, not a crash.
        return false;
      }
    },
  };
}
