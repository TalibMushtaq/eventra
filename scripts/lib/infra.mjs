import { join } from "node:path";
import { apiDir, repoRoot } from "./paths.mjs";
import { readEnvFile } from "./env.mjs";
import { delay, runCommand, runCommandSync } from "./proc.mjs";
import { info } from "./ui.mjs";
import { scriptError } from "./errors.mjs";

const POSTGRES_TIMEOUT_MS = 90_000;
const POSTGRES_POLL_MS = 2_000;
const SERVICE_NAMES = ["db", "minio"];

export function readApiEnv() {
  return readEnvFile(join(apiDir, ".env"));
}

// `pg_isready` needs the role and database name that compose actually created.
// The URL is the only place the database name is configured, so parse it
// instead of hardcoding tickets_dev (the test database differs).
export function parseDatabaseTarget(databaseUrl) {
  const fallback = { user: "app", database: "tickets_dev" };

  if (!databaseUrl) {
    return fallback;
  }

  let url;

  try {
    url = new URL(databaseUrl);
  } catch {
    return fallback;
  }

  const user = decodeURIComponent(url.username) || fallback.user;
  const database = decodeURIComponent(url.pathname.replace(/^\//, "")) || fallback.database;

  // These values become command arguments; reject anything that could be
  // misread by a Windows command shell rather than quoting around it.
  if (!/^[A-Za-z0-9_.-]+$/.test(user) || !/^[A-Za-z0-9_.-]+$/.test(database)) {
    throw scriptError(
      "Unsupported DATABASE_URL",
      "the PostgreSQL user and database name must use letters, digits, dot, dash or underscore.",
      "Edit DATABASE_URL in apps/api/.env so the role and database use simple names.",
    );
  }

  return { user, database };
}

export async function startComposeServices() {
  info(`$ docker compose up -d ${SERVICE_NAMES.join(" ")}`);

  try {
    await runCommand("docker", ["compose", "up", "-d", ...SERVICE_NAMES], { cwd: repoRoot });
  } catch {
    throw scriptError(
      "Could not start PostgreSQL and MinIO",
      "the API and uploads need both containers, and setup cannot continue without them.",
      "Check Docker is running, free ports 5433, 9000 and 9001, then inspect: docker compose logs db minio",
    );
  }
}

// Poll instead of sleeping blindly: Postgres usually takes a few seconds but a
// rebuild of the image can take much longer, and a hard 90s cap keeps setup
// from hanging forever.
export async function waitForPostgres({ user, database, timeoutMs = POSTGRES_TIMEOUT_MS }) {
  const startedAt = Date.now();
  let attempt = 0;

  info(`Waiting for PostgreSQL (database "${database}") to accept connections...`);

  for (;;) {
    attempt += 1;

    const result = runCommandSync(
      "docker",
      ["compose", "exec", "-T", "db", "pg_isready", "-U", user, "-d", database],
      { cwd: repoRoot, timeout: 10_000 },
    );

    if (result.status === 0) {
      return { attempts: attempt, waitedMs: Date.now() - startedAt };
    }

    if (result.error && result.error.code === "ENOENT") {
      throw scriptError(
        "Could not run docker compose",
        "PostgreSQL readiness is checked through the Docker CLI.",
        "Reopen your terminal so the Docker CLI is on PATH, then re-run this command.",
      );
    }

    if (Date.now() - startedAt >= timeoutMs) {
      throw scriptError(
        "PostgreSQL did not become ready in 90 seconds",
        "the API and migrations cannot connect until the database accepts connections.",
        `Inspect the container with: docker compose logs db   (then retry: docker compose exec -T db pg_isready -U ${user} -d ${database})`,
      );
    }

    if (attempt % 5 === 0) {
      info(`Still waiting after ${Math.round((Date.now() - startedAt) / 1000)}s...`);
    }

    await delay(POSTGRES_POLL_MS);
  }
}

// The init container creates the bucket with `mc mb --ignore-existing`, so this
// is safe to run on every setup and dev start.
export async function ensureMinioBucket() {
  try {
    // -T keeps this working in non-interactive shells and CI, where Compose
    // cannot allocate a pseudo-TTY for `run`.
    await runCommand("docker", ["compose", "run", "--rm", "-T", "minio-init"], { cwd: repoRoot });
  } catch {
    throw scriptError(
      "Could not create the MinIO bucket",
      "image uploads fail until the event-media bucket exists.",
      "Inspect the containers with: docker compose logs minio minio-init   (then re-run this command)",
    );
  }
}

// Shared by setup and dev so the infrastructure sequence only exists once.
export async function ensureLocalInfrastructure(env) {
  const target = parseDatabaseTarget(env.DATABASE_URL);

  await startComposeServices();
  const waited = await waitForPostgres(target);
  await ensureMinioBucket();

  return { ...target, ...waited };
}
