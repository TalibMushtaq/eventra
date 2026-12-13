import { repoRoot } from "./lib/paths.mjs";
import { ScriptError } from "./lib/errors.mjs";
import { banner, info, printFailure, printStep, success, warn } from "./lib/ui.mjs";
import { formatCommand, runCommand } from "./lib/proc.mjs";
import { readEnvFile } from "./lib/env.mjs";
import { prepareEnvFiles } from "./lib/env-files.mjs";
import { assertDockerReady, assertNodeVersion, assertPnpmVersion } from "./lib/prerequisites.mjs";
import { ensureLocalInfrastructure, readApiEnv } from "./lib/infra.mjs";
import { printAppSummary } from "./lib/summary.mjs";
import { runDevServer } from "./lib/dev-server.mjs";

const TOTAL_STEPS = 9;

async function runStep(command, args, failure) {
  info(`$ ${formatCommand(command, args)}`);

  try {
    await runCommand(command, args, { cwd: repoRoot });
  } catch {
    throw new ScriptError(failure);
  }
}

async function seedAdmin() {
  try {
    await runCommand("pnpm", ["--filter", "@app/api", "db:seed"], { cwd: repoRoot });
    return true;
  } catch {
    // A missing or conflicting admin is recoverable and must not stop the app
    // from running: discovery and booking work without an admin account.
    warn("Admin seed failed; the catalogue can still be seeded and the app can start.");
    info("To fix it:");
    info("  1. Set ADMIN_EMAIL and ADMIN_PASSWORD in apps/api/.env.");
    info("  2. Run: pnpm --filter @app/api db:seed");
    info("An account that already exists as a regular USER cannot be promoted automatically;");
    info("use a different email or promote it deliberately.");
    return false;
  }
}

async function setup() {
  banner("Eventra local setup", "One command from a fresh clone to a running app.");

  printStep(1, TOTAL_STEPS, "Checking prerequisites");
  const node = assertNodeVersion();
  const pnpm = assertPnpmVersion();
  assertDockerReady();
  success(`Node ${node.actual}, pnpm ${pnpm.actual}, Docker ready.`);

  printStep(2, TOTAL_STEPS, "Installing dependencies");
  await runStep("pnpm", ["install", "--frozen-lockfile"], {
    title: "Dependency install failed",
    why: "nothing can be built or started until the workspace packages are installed.",
    fix: "Run `pnpm install --frozen-lockfile` and fix the reported error. If pnpm-lock.yaml is out of sync, run `pnpm install`, verify the diff and commit the lockfile.",
  });
  success("Dependencies installed.");

  printStep(3, TOTAL_STEPS, "Preparing environment files");
  const envFiles = prepareEnvFiles();

  // Re-read after creation so later steps use the same values as the API.
  const env = readEnvFile(envFiles.main.path);

  printStep(4, TOTAL_STEPS, "Building shared contracts");
  // Both apps and the seed scripts import @app/contracts, which resolves to its
  // compiled dist output. dist is gitignored, so seeds fail on a fresh clone
  // unless contracts are built before Prisma work begins.
  await runStep("pnpm", ["exec", "turbo", "run", "build", "--filter=@app/contracts"], {
    title: "Building @app/contracts failed",
    why: "the API, web app and seed scripts all import the compiled @app/contracts package.",
    fix: "Run `pnpm exec turbo run build --filter=@app/contracts` and fix the reported TypeScript error.",
  });
  success("@app/contracts built.");

  printStep(5, TOTAL_STEPS, "Starting PostgreSQL and MinIO");
  const target = await ensureLocalInfrastructure(env);
  success(
    `Infrastructure ready (database "${target.database}", event-media bucket ensured).`,
  );

  printStep(6, TOTAL_STEPS, "Generating the Prisma client");
  await runStep("pnpm", ["--filter", "@app/api", "db:generate"], {
    title: "Prisma client generation failed",
    why: "the API imports the generated client, which is not checked into the repository.",
    fix: "Run `pnpm --filter @app/api db:generate` and fix the reported schema error.",
  });
  success("Prisma client generated.");

  printStep(7, TOTAL_STEPS, "Applying database migrations");
  // `migrate deploy` only applies committed migrations. `migrate dev` can
  // prompt for a reset on drift, which must never happen to a developer's data.
  await runStep("pnpm", ["--filter", "@app/api", "db:migrate:deploy"], {
    title: "Applying database migrations failed",
    why: "the API queries fail against missing tables; pending migrations must be applied first.",
    fix: "Run `pnpm --filter @app/api db:migrate:deploy` and check that PostgreSQL is healthy: docker compose logs db",
  });
  success("Migrations applied; existing data and bookings were preserved.");

  printStep(8, TOTAL_STEPS, "Seeding the database");
  const adminSeeded = await seedAdmin();
  await runStep("pnpm", ["--filter", "@app/api", "db:seed:events"], {
    title: "Sample event seed failed",
    why: "the catalogue would be empty and discovery has nothing to show.",
    fix: "Run `pnpm --filter @app/api db:seed:events` and check that migrations are applied and @app/contracts built.",
  });
  success(
    adminSeeded
      ? "Database seeded (admin account and sample events)."
      : "Database seeded (sample events; admin account still needs attention).",
  );

  printStep(9, TOTAL_STEPS, "Ready");
  printAppSummary(readApiEnv());
  success("Setup finished; the infrastructure and database are ready.");
  console.log("");
  info("Starting the API and web app with live reload. Press Ctrl+C to stop.");

  // Foreground, never detached: the wrapper's exit code must stay the dev
  // server's exit code so `pnpm setup` fails when the app fails to start.
  process.exitCode = await runDevServer();
}

setup().catch((error) => {
  if (error instanceof ScriptError) {
    printFailure(error);
  } else {
    printFailure({
      title: "Unexpected error during setup",
      why: error instanceof Error ? error.message : String(error),
      fix: "Re-run `pnpm setup`. If it keeps failing, fix the error above and report it.",
    });
  }

  process.exitCode = 1;
});
