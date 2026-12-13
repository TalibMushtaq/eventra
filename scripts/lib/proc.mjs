import { spawn, spawnSync } from "node:child_process";

// pnpm and docker are .cmd shims on Windows, so they only resolve through a
// shell. Argument arrays are still used everywhere to avoid string injection.
export const useShell = process.platform === "win32";

export function formatCommand(command, args) {
  return [command, ...args].join(" ");
}

export class CommandError extends Error {
  constructor(command, args, code, signal) {
    const reason = signal ? `terminated by ${signal}` : `exit code ${code}`;
    super(`${formatCommand(command, args)} failed with ${reason}`);
    this.name = "CommandError";
    this.command = command;
    this.args = args;
    this.code = code;
    this.signal = signal;
  }
}

// Long-running steps inherit stdio so install/build output streams live.
export function runCommand(command, args, { cwd, env = process.env, stdio = "inherit" } = {}) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const child = spawn(command, args, { cwd, env, stdio, shell: useShell });

    child.on("error", (error) => {
      if (settled) {
        return;
      }

      settled = true;
      reject(error);
    });

    child.on("close", (code, signal) => {
      if (settled) {
        return;
      }

      settled = true;

      if (code === 0) {
        resolve();
        return;
      }

      reject(new CommandError(command, args, code, signal));
    });
  });
}

// Short probes only (version checks, pg_isready polling). Always bounded by a
// timeout so a wedged daemon cannot hang setup forever.
export function runCommandSync(command, args, { cwd, timeout = 20_000 } = {}) {
  return spawnSync(command, args, {
    cwd,
    shell: useShell,
    encoding: "utf8",
    timeout,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

export function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
