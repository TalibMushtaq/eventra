// Plain ASCII only: Windows cmd.exe and narrow terminals mangle unicode, and
// colour is not worth the escaping complexity in nested shell output.
export function banner(title, subtitle) {
  console.log("");
  console.log("=".repeat(64));
  console.log(title);
  console.log(subtitle);
  console.log("=".repeat(64));
}

export function printStep(index, total, title) {
  console.log("");
  console.log(`[${index}/${total}] ${title}`);
}

export function info(message) {
  console.log(`  ${message}`);
}

export function success(message) {
  console.log(`  OK: ${message}`);
}

export function warn(message) {
  console.log(`  WARNING: ${message}`);
}

// One consistent failure block for every expected error: what failed, why it
// matters and the command that fixes it. Deliberately no stack trace.
export function printFailure({ title, why, fix }) {
  console.error("");
  console.error(`FAILED: ${title}`);

  if (why) {
    console.error(`Why: ${why}`);
  }

  if (fix) {
    console.error(`Fix: ${fix}`);
  }
}
