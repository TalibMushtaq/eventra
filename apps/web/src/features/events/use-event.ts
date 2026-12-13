import { useCallback, useEffect, useState } from "react";
import type { PublicEvent } from "@app/contracts";
import { ApiError, api } from "../../lib/api";

export type EventLoadStatus = "loading" | "ready" | "not-found" | "error";

interface Snapshot {
  id: string;
  attempt: number;
  event: PublicEvent | null;
  notFound: boolean;
  error: string | null;
  sessionExpired: boolean;
}

function messageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return "Cannot reach the server. Check your connection and try again.";
    }

    if (error.status === 401) {
      return "Your session has ended. Sign in again to view this event.";
    }
  }

  return "We could not load this event right now.";
}

/**
 * Load one event by id from the authenticated detail endpoint.
 *
 * A missing or malformed id is a not-found state rather than an error: it is
 * the expected result of an old link, while a transport or server failure is
 * recoverable and offers Retry. `refresh` silently re-reads availability after
 * a booking or a conflict without replacing the page with a loading state.
 */
export function useEvent(id: string | undefined) {
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  useEffect(() => {
    if (!id) {
      return;
    }

    let active = true;

    api.events
      .get(id)
      .then(({ event }) => {
        if (active) {
          setSnapshot({
            id,
            attempt,
            event,
            notFound: false,
            error: null,
            sessionExpired: false,
          });
        }
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }

        const missing =
          error instanceof ApiError &&
          (error.status === 404 || error.status === 400);

        setSnapshot({
          id,
          attempt,
          event: null,
          notFound: missing,
          error: missing ? null : messageFor(error),
          sessionExpired: error instanceof ApiError && error.status === 401,
        });
      });

    return () => {
      active = false;
    };
  }, [id, attempt]);

  const current =
    id && snapshot?.id === id && snapshot.attempt === attempt
      ? snapshot
      : null;

  const status: EventLoadStatus = !id
    ? "not-found"
    : current === null
      ? "loading"
      : current.notFound
        ? "not-found"
        : current.error
          ? "error"
          : "ready";

  const reload = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  // Booking conflicts and successes only need fresh inventory, so keep the
  // current event on screen when this background read fails.
  const refresh = useCallback(async (): Promise<PublicEvent | null> => {
    if (!id) {
      return null;
    }

    try {
      const { event } = await api.events.get(id);
      setSnapshot({
        id,
        attempt,
        event,
        notFound: false,
        error: null,
        sessionExpired: false,
      });
      return event;
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 404 || error.status === 400)
      ) {
        setSnapshot({
          id,
          attempt,
          event: null,
          notFound: true,
          error: null,
          sessionExpired: false,
        });
      }

      return null;
    }
  }, [id, attempt]);

  return {
    status,
    event: current?.event ?? null,
    error: current?.error ?? null,
    sessionExpired: current?.sessionExpired ?? false,
    reload,
    refresh,
  };
}
