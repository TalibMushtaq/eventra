import { readFileSync } from "node:fs";
import { join } from "node:path";
import { repoRoot } from "./paths.mjs";
import { compareVersions, isValidVersion } from "./versions.mjs";
import { runCommandSync } from "./proc.mjs";
import { scriptError } from "./errors.mjs";

const FALLBACK_NODE_VERSION = "26.2.0";
const FALLBACK_PNPM_VERSION = "11.29.1";

export function requiredNodeVersion() {
  try {
    return readFileSync(join(repoRoot, ".nvmrc"), "utf8").trim() || FALLBACK_NODE_VERSION;
  } catch {
    return FALLBACK_NODE_VERSION;
  }
}

// The pin lives in package.json so pnpm and this script cannot drift apart.
export function requiredPnpmVersion() {
  try {
    const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
    const pin = String(pkg.packageManager ?? "");
    const version = pin.startsWith("pnpm@") ? pin.slice("pnpm@".length) : pin;
    return version || FALLBACK_PNPM_VERSION;
  } catch {
    return FALLBACK_PNPM_VERSION;
  }
}

export function assertNodeVersion() {
  const required = requiredNodeVersion();
  const actual = process.versions.node;

  if (compareVersions(actual, required) < 0) {
    throw scriptError(
      `Node ${actual} is too old`,
      `this monorepo requires Node ${required} or newer (pinned in .nvmrc).`,
      `nvm install ${required} && nvm use ${required}   (Windows nvm-windows: nvm install ${required} then nvm use ${required})`,
    );
  }

  return { actual, required };
}

export function assertPnpmVersion() {
  const required = requiredPnpmVersion();
  const result = runCommandSync("pnpm", ["--version"], { timeout: 20_000 });
  const actual = result.status === 0 ? String(result.stdout ?? "").trim() : "";

  if (result.error || result.status !== 0 || !isValidVersion(actual)) {
    throw scriptError(
      "pnpm is not available",
      `dependencies and workspace scripts run through pnpm ${required}.`,
      `npm install -g pnpm@${required}   (or: corepack prepare pnpm@${required} --activate)`,
    );
  }

  if (compareVersions(actual, required) < 0) {
    throw scriptError(
      `pnpm ${actual} is too old`,
      `package.json pins pnpm ${required} via the packageManager field.`,
      `npm install -g pnpm@${required}   (or: corepack prepare pnpm@${required} --activate)`,
    );
  }

  return { actual, required };
}

// All three checks matter: the CLI, the Compose v2 plugin and a reachable
// daemon. `docker info` is the only reliable signal that containers can start.
export function assertDockerReady() {
  const cli = runCommandSync("docker", ["--version"], { timeout: 20_000 });

  if (cli.error || cli.status !== 0) {
    throw scriptError(
      "Docker CLI not found",
      "PostgreSQL and MinIO run as local Docker containers.",
      "Install Docker Desktop (https://www.docker.com/products/docker-desktop/) and reopen your terminal.",
    );
  }

  const compose = runCommandSync("docker", ["compose", "version"], { timeout: 20_000 });

  if (compose.error || compose.status !== 0) {
    throw scriptError(
      "Docker Compose v2 is not available",
      "the database and object storage are defined in docker-compose.yml and need `docker compose`.",
      "Update Docker Desktop, or install the Compose plugin: https://docs.docker.com/compose/install/",
    );
  }

  const daemon = runCommandSync("docker", ["info"], { timeout: 30_000 });

  if (daemon.error || daemon.status !== 0) {
    throw scriptError(
      "Docker daemon is not running",
      "the containers cannot start until Docker itself accepts commands.",
      "Start Docker Desktop (or the Docker service), wait until it reports ready, then re-run this command.",
    );
  }

  return { version: String(cli.stdout ?? "").trim() };
}
