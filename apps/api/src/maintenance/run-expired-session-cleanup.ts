import "dotenv/config";
import { createAuthRepository } from "../modules/auth/auth.repository.js";
import { disconnectPrisma, prisma } from "../prisma.js";

async function main(): Promise<void> {
  const repository = createAuthRepository(prisma);
  const deleted = await repository.deleteExpiredSessions(new Date());

  console.log(`Deleted ${deleted} expired session${deleted === 1 ? "" : "s"}.`);
}

main()
  .catch(() => {
    console.error("Expired-session cleanup failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma().catch(() => undefined);
  });
