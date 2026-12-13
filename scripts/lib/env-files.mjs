import { join } from "node:path";
import { apiDir } from "./paths.mjs";
import { displayPath, ensureEnvFile } from "./env.mjs";
import { success } from "./ui.mjs";

// Shared by setup and dev: create missing env files from their examples, never
// overwrite, and report per file whether anything was touched.
export function prepareEnvFiles() {
  const main = ensureEnvFile(join(apiDir, ".env.example"), join(apiDir, ".env"));
  const test = ensureEnvFile(join(apiDir, ".env.test.example"), join(apiDir, ".env.test"));

  for (const result of [main, test]) {
    const action = result.status === "created" ? "created from example" : "kept existing";
    success(`${displayPath(result.path)}: ${action}`);
  }

  return { main, test };
}
