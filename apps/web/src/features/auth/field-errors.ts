export function toFieldErrors(
  issues: ReadonlyArray<{ path: readonly PropertyKey[]; message: string }>,
): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");

    // Keep the first message per field; later issues are usually duplicates.
    if (!errors[key]) {
      errors[key] = issue.message;
    }
  }

  return errors;
}
