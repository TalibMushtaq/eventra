/** Raised when the canonical event code is already taken. */
export class EventCodeInUseError extends Error {
  constructor() {
    super("That event code is already in use.");
    this.name = "EventCodeInUseError";
  }
}
