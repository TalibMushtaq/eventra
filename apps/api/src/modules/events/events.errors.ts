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
  constructor(message = "Started events cannot be rescheduled.") {
    super(message);
    this.name = "EventAlreadyStartedError";
  }
}

/** Raised when added seats would push a counter past the database limit. */
export class SeatCapacityOverflowError extends Error {
  constructor() {
    super("Adding those seats would exceed the maximum capacity.");
    this.name = "SeatCapacityOverflowError";
  }
}

/** Raised when a booking asks for more seats than remain available. */
export class InsufficientSeatsError extends Error {
  constructor() {
    super("Not enough seats available.");
    this.name = "InsufficientSeatsError";
  }
}

/** Raised when a reschedule or archive would move a sale deadline. */
export class EventHasConfirmedBookingsError extends Error {
  constructor(message = "Events with confirmed bookings cannot be rescheduled.") {
    super(message);
    this.name = "EventHasConfirmedBookingsError";
  }
}
