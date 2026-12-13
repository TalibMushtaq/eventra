import { ScriptError } from "./lib/errors.mjs";
import { banner, info, printFailure, printStep, success } from "./lib/ui.mjs";
import { readEnvFile } from "./lib/env.mjs";
import { prepareEnvFiles } from "./lib/env-files.mjs";
import { assertDockerReady } from "./lib/prerequisites.mjs";
import { ensureLocalInfrastructure, readApiEnv } from "./lib/infra.mjs";
import { printAppSummary } from "./lib/summary.mjs";
import { runDevServer } from "./lib/dev-server.mjs";

const TOTAL_STEPS = 4;

async function dev() {
  banner("Eventra dev", "Ensuring local infrastructure, then starting the API and web app.");

  printStep(1, TOTAL_STEPS, "Checking Docker");
  assertDockerReady();
  success("Docker is running.");

  printStep(2, TOTAL_STEPS, "Preparing environment files");
  const envFiles = prepareEnvFiles();

  // A freshly created .env means a fresh clone: dependencies, contracts,
  // migrations and seeds have not run yet, so starting now would serve a
  // half-configured app. Stop instead of guessing.
  if (envFiles.main.status === "created") {
    throw new ScriptError({
      title: "Fresh clone detected; apps/api/.env was just created from the example",
      why: "dependencies, shared contracts, migrations and seed data are still missing, so the app would start half-configured.",
      fix: "Run `pnpm setup` once (it installs, migrates and seeds), then use `pnpm dev` for subsequent runs.",
    });
  }

  const env = readEnvFile(envFiles.main.path);

  printStep(3, TOTAL_STEPS, "Ensuring PostgreSQL and MinIO");
  const target = await ensureLocalInfrastructure(env);
  success(
    `Infrastructure ready (database "${target.database}", event-media bucket ensured).`,
  );

  printStep(4, TOTAL_STEPS, "Ready");
  printAppSummary(readApiEnv());
  success("Dev environment verified.");
  console.log("");
  info("Starting the API and web app with live reload. Press Ctrl+C to stop.");

  // dev intentionally skips install, Prisma generation, migrations and seeds;
  // `pnpm setup` owns those one-time steps.
  process.exitCode = await runDevServer();
}

dev().catch((error) => {
  if (error instanceof ScriptError) {
    printFailure(error);
  } else {
    printFailure({
      title: "Unexpected error while starting dev",
      why: error instanceof Error ? error.message : String(error),
      fix: "Re-run `pnpm dev`. If it keeps failing, run `pnpm setup` for a full setup.",
    });
  }

  process.exitCode = 1;
});
