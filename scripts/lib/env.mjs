import { relative } from "node:path";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { repoRoot } from "./paths.mjs";
import { scriptError } from "./errors.mjs";

// Tiny KEY=VALUE reader. The API itself uses dotenv, but the root scripts run
// before dependencies are guaranteed to exist, so they must not import it.
export function parseEnv(content) {
  const env = {};

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line || line.startsWith("#")) {
      continue;
    }

    const separator = line.indexOf("=");

    if (separator <= 0) {
      continue;
    }

    const key = line.slice(0, separator).trim();

    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      continue;
    }

    let value = line.slice(separator + 1).trim();
    const quoted =
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"));

    if (quoted && value.length >= 2) {
      value = value.slice(1, -1);
    }

    env[key] = value;
  }

  return env;
}

export function readEnvFile(path) {
  return existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : {};
}

// Only ever creates: an existing file may hold the developer's database URL,
// admin credentials or storage keys and must survive repeated setup runs.
export function ensureEnvFile(examplePath, targetPath) {
  if (existsSync(targetPath)) {
    return { status: "kept", path: targetPath };
  }

  if (!existsSync(examplePath)) {
    throw scriptError(
      `Missing example file ${displayPath(examplePath)}`,
      "the environment file is created from its checked-in example.",
      "Restore the example file from version control, then re-run this command.",
    );
  }

  copyFileSync(examplePath, targetPath);
  return { status: "created", path: targetPath };
}

export function displayPath(path) {
  return relative(repoRoot, path);
}
