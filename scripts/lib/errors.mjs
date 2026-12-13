// Expected, user-actionable failures carry the copy that the entry points
// print, so prerequisites never surface a raw stack trace.
export class ScriptError extends Error {
  constructor({ title, why, fix }) {
    super(title);
    this.name = "ScriptError";
    this.title = title;
    this.why = why;
    this.fix = fix;
  }
}

export function scriptError(title, why, fix) {
  return new ScriptError({ title, why, fix });
}
