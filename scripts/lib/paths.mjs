import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Resolve from this module's own location so `pnpm setup` behaves the same no
// matter which directory the developer (or a wrapper) invoked it from.
export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const apiDir = join(repoRoot, "apps", "api");
