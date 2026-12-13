import { info } from "./ui.mjs";

// The compose ports are fixed in docker-compose.yml; none of them are env
// configurable today, so the summary stays honest by mirroring that file.
const WEB_URL = "http://localhost:5173";
const MINIO_CONSOLE_URL = "http://localhost:9001";

function apiPort(env) {
  return /^\d+$/.test(env.PORT ?? "") ? env.PORT : "3000";
}

// Prints the developer's own local seed credentials only (read from
// apps/api/.env). They are never written anywhere else or logged by the app.
export function printAppSummary(env) {
  const storageUser = env.STORAGE_ACCESS_KEY_ID || "minioadmin";
  const storagePassword = env.STORAGE_SECRET_ACCESS_KEY || "minioadmin";

  console.log("");
  console.log("Eventra URLs");
  // Vite falls back to the next free port when 5173 is taken, so point the
  // developer at its own output instead of implying the default is guaranteed.
  info(`Web:           ${WEB_URL}  (Vite prints the next free port if 5173 is busy)`);
  info(`API:           http://localhost:${apiPort(env)}`);
  info(`MinIO console: ${MINIO_CONSOLE_URL}  (${storageUser} / ${storagePassword})`);

  console.log("");
  console.log("Sign in");

  if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) {
    info(`Admin email:    ${env.ADMIN_EMAIL}`);
    info(`Admin password: ${env.ADMIN_PASSWORD}`);
    info("(from apps/api/.env; change them there and re-run: pnpm --filter @app/api db:seed)");
  } else {
    info("No admin credentials are set in apps/api/.env yet.");
    info("Add ADMIN_EMAIL and ADMIN_PASSWORD there, then run:");
    info("  pnpm --filter @app/api db:seed");
  }
}
