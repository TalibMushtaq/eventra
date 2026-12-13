/** Raised when the booking id does not resolve to a row. */
export class BookingNotFoundError extends Error {
  constructor() {
    super("Booking not found.");
    this.name = "BookingNotFoundError";
  }
}

/** Raised when the caller does not own the booking. */
export class BookingNotOwnedError extends Error {
  constructor() {
    super("You can only cancel your own bookings.");
    this.name = "BookingNotOwnedError";
  }
}

/** Raised when the booking is not in a cancellable state. */
export class BookingAlreadyCancelledError extends Error {
  constructor() {
    super("This booking is already cancelled.");
    this.name = "BookingAlreadyCancelledError";
  }
}
