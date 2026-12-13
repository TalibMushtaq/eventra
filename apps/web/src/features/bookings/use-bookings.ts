import { useCallback, useEffect, useState } from "react";
import type { PublicBookingHistory } from "@app/contracts";
import { ApiError, api } from "../../lib/api";

export type BookingsStatus = "loading" | "ready" | "error" | "session-expired";

interface Snapshot {
  attempt: number;
  bookings: PublicBookingHistory[];
  error: string | null;
  sessionExpired: boolean;
}

function messageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return "Cannot reach the server. Check your connection and try again.";
    }
  }

  return "We could not load your bookings right now.";
}

/**
 * The signed-in user's booking history.
 *
 * The endpoint scopes by session, so there is no user id to pass or override.
 * `refresh` re-reads the list after a cancellation without replacing the page
 * with a spinner; if the session has expired in the meantime it surfaces the
 * dedicated sign-in state instead of an empty history.
 */
export function useBookings() {
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  useEffect(() => {
    let active = true;

    api.bookings
      .mine()
      .then(({ bookings }) => {
        if (active) {
          setSnapshot({
            attempt,
            bookings,
            error: null,
            sessionExpired: false,
          });
        }
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }

        const expired = error instanceof ApiError && error.status === 401;

        setSnapshot({
          attempt,
          bookings: [],
          error: expired ? null : messageFor(error),
          sessionExpired: expired,
        });
      });

    return () => {
      active = false;
    };
  }, [attempt]);

  const current = snapshot?.attempt === attempt ? snapshot : null;

  const status: BookingsStatus =
    current === null
      ? "loading"
      : current.sessionExpired
        ? "session-expired"
        : current.error
          ? "error"
          : "ready";

  const reload = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  const refresh = useCallback(async (): Promise<
    PublicBookingHistory[] | null
  > => {
    try {
      const { bookings } = await api.bookings.mine();
      setSnapshot({ attempt, bookings, error: null, sessionExpired: false });
      return bookings;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSnapshot({
          attempt,
          bookings: [],
          error: null,
          sessionExpired: true,
        });
      }

      return null;
    }
  }, [attempt]);

  return {
    status,
    bookings: current?.bookings ?? [],
    error: current?.error ?? null,
    reload,
    refresh,
  };
}
