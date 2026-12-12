/**
 * Password hashing boundary for the auth service.
 *
 * Keeping this behind an interface lets tests use cheap parameters while
 * production uses the configured Argon2id cost.
 */
export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, hash: string): Promise<boolean>;
}
