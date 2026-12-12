import "dotenv/config";
import { createApp } from "./app.js";
import { env } from "./env.js";
import { connectPrisma, disconnectPrisma } from "./prisma.js";

async function start(): Promise<void> {
  // Fail before accepting traffic if the database is unreachable.
  await connectPrisma();

  const server = createApp().listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT}`);
  });

  let shuttingDown = false;

  const shutdown = (signal: NodeJS.Signals): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`Received ${signal}; closing the HTTP server and Prisma connections.`);

    // Stop accepting new requests first, then release the database pool.
    server.close((error) => {
      if (error) {
        console.error("Failed to close the HTTP server cleanly.", error);
        process.exitCode = 1;
      }

      void disconnectPrisma().catch((disconnectError: unknown) => {
        console.error("Failed to disconnect Prisma cleanly.", disconnectError);
        process.exitCode = 1;
      });
    });
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

start().catch(async (error: unknown) => {
  console.error("Failed to start the API.", error);
  await disconnectPrisma().catch(() => undefined);
  process.exitCode = 1;
});
