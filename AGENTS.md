# Project Agent Instructions

## Authentication and passwords

- Passwords use Argon2id behind a `PasswordHasher` interface (`hash`, `verify`),
  injected into the auth service.
- Session tokens stay `crypto.randomBytes` + SHA-256.
- Hash params come from config: cheap in `.env.test`, OWASP-or-stronger in
  production.
- Password length: min 8, max 128 (Zod).

## Argon2id configuration

- `ARGON2_MEMORY_KIB`, `ARGON2_TIME_COST`, and `ARGON2_PARALLELISM` are validated
  at startup.
- Production rejects values below the OWASP baseline of 19 MiB and 2 iterations.
