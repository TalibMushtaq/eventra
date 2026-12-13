import { useCallback, useEffect, useState } from "react";
import type { PublicEvent } from "@app/contracts";
import { ApiError, api } from "../../lib/api";

export type AdminEventsStatus =
  | "loading"
  | "ready"
  | "error"
  | "session-expired"
  | "forbidden";

interface Snapshot {
  attempt: number;
  events: PublicEvent[];
  error: string | null;
  sessionExpired: boolean;
  forbidden: boolean;
}

function messageFor(error: unknown): string {
  if (error instanceof ApiError && error.status === 0) {
    return "Cannot reach the server. Check your connection and try again.";
  }

  return "We could not load the event catalogue right now.";
}

/**
 * The admin dashboard's working set.
 *
 * `GET /api/events` is the upcoming discovery collection: it is the only event
 * inventory the frontend can read without a new endpoint. Past and archived
 * events are therefore outside this dashboard, and the page says so rather
 * than presenting the list as complete history.
 */
export function useAdminEvents() {
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  useEffect(() => {
    let active = true;

    api.events
      .list()
      .then(({ events }) => {
        if (active) {
          setSnapshot({
            attempt,
            events,
            error: null,
            sessionExpired: false,
            forbidden: false,
          });
        }
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }

        const expired = error instanceof ApiError && error.status === 401;
        const forbidden = error instanceof ApiError && error.status === 403;

        setSnapshot({
          attempt,
          events: [],
          error:
            expired || forbidden ? null : messageFor(error),
          sessionExpired: expired,
          forbidden,
        });
      });

    return () => {
      active = false;
    };
  }, [attempt]);

  const current = snapshot?.attempt === attempt ? snapshot : null;

  const status: AdminEventsStatus =
    current === null
      ? "loading"
      : current.sessionExpired
        ? "session-expired"
        : current.forbidden
          ? "forbidden"
          : current.error
            ? "error"
            : "ready";

  const reload = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  const refresh = useCallback(async (): Promise<PublicEvent[] | null> => {
    try {
      const { events } = await api.events.list();
      setSnapshot({
        attempt,
        events,
        error: null,
        sessionExpired: false,
        forbidden: false,
      });
      return events;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSnapshot({
          attempt,
          events: [],
          error: null,
          sessionExpired: true,
          forbidden: false,
        });
      }

      return null;
    }
  }, [attempt]);

  return {
    status,
    events: current?.events ?? [],
    error: current?.error ?? null,
    reload,
    refresh,
  };
}
