import { spawn } from "node:child_process";
import { repoRoot } from "./paths.mjs";
import { formatCommand, useShell } from "./proc.mjs";
import { info } from "./ui.mjs";

// Runs the full Turborepo dev pipeline in the foreground and resolves with its
// exit code, so the wrapper can propagate failures instead of detaching.
export function runDevServer() {
  const command = "pnpm";
  const args = ["exec", "turbo", "run", "dev"];

  info(`$ ${formatCommand(command, args)}`);

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: repoRoot,
      stdio: "inherit",
      shell: useShell,
    });

    let forwarded = false;

    // Ctrl+C already reaches the shared terminal process group, but forwarding
    // keeps the child from being orphaned when the wrapper alone is signalled.
    const forward = (signal) => {
      if (forwarded) {
        // A wedged dev server must not trap the developer: the second signal
        // exits the wrapper directly.
        process.exit(signal === "SIGINT" ? 130 : 143);
      }

      forwarded = true;

      if (child.exitCode === null && child.signalCode === null) {
        child.kill(signal);
      }
    };

    const onSigint = () => forward("SIGINT");
    const onSigterm = () => forward("SIGTERM");
    const cleanup = () => {
      process.off("SIGINT", onSigint);
      process.off("SIGTERM", onSigterm);
    };

    process.on("SIGINT", onSigint);
    process.on("SIGTERM", onSigterm);

    child.on("error", (error) => {
      cleanup();
      reject(error);
    });

    child.on("close", (code, signal) => {
      cleanup();

      // Mirror the shell convention for a child killed by a signal, since Node
      // reports signal !== null and code === null in that case.
      if (signal) {
        resolve(signal === "SIGTERM" ? 143 : 130);
        return;
      }

      resolve(code ?? 1);
    });
  });
}
