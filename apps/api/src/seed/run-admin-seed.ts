import "dotenv/config";
import { env } from "../env.js";
import { createArgon2PasswordHasher } from "../modules/auth/argon2-password-hasher.js";
import { disconnectPrisma, prisma } from "../prisma.js";
import {
  AdminSeedCollisionError,
  AdminSeedConfigError,
  formatAdminSeedResult,
  parseAdminSeedEnv,
  seedAdmin,
} from "./admin-seed.js";

async function main(): Promise<void> {
  const input = parseAdminSeedEnv(process.env);
  const passwordHasher = createArgon2PasswordHasher(env);
  const result = await seedAdmin({ db: prisma, passwordHasher }, input);

  console.log(formatAdminSeedResult(result, input.ADMIN_EMAIL));
}

main()
  .catch((error: unknown) => {
    if (error instanceof AdminSeedConfigError || error instanceof AdminSeedCollisionError) {
      console.error(error.message);
    } else {
      console.error("Admin seed failed.");
    }

    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma().catch(() => undefined);
  });
