/** Raised when the canonical event code is already taken. */
export class EventCodeInUseError extends Error {
  constructor() {
    super("That event code is already in use.");
    this.name = "EventCodeInUseError";
  }
}

/** Raised when an event is missing or archived, so it is not addressable. */
export class EventNotFoundError extends Error {
  constructor() {
    super("Event not found.");
    this.name = "EventNotFoundError";
  }
}

/** Raised when a started event would return to discovery. */
export class EventAlreadyStartedError extends Error {
  constructor() {
    super("Started events cannot be rescheduled.");
    this.name = "EventAlreadyStartedError";
  }
}

/** Raised when a reschedule would move a sale deadline. */
export class EventHasConfirmedBookingsError extends Error {
  constructor() {
    super("Events with confirmed bookings cannot be rescheduled.");
    this.name = "EventHasConfirmedBookingsError";
  }
}
