import { useCallback, useEffect, useState } from "react";
import type { PublicEvent } from "@app/contracts";
import { ApiError, api } from "../../lib/api";

export type EventsLoadStatus = "idle" | "loading" | "ready" | "error";

interface Snapshot {
  attempt: number;
  events: PublicEvent[];
  error: string | null;
}

function messageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return "Cannot reach the server. Check your connection and try again.";
    }

    if (error.status === 401) {
      return "Your session has ended. Sign in again to see what is on.";
    }
  }

  return "We could not load events right now.";
}

/**
 * Fetch the upcoming catalogue for signed-in visitors.
 *
 * Discovery endpoints require a session, so anonymous visitors stay `idle`
 * and the homepage shows its public editorial shell instead of protected
 * data. Loading is derived from the absence of a result for the current
 * attempt rather than written synchronously inside the effect.
 */
export function useUpcomingEvents(enabled: boolean) {
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let active = true;

    api.events
      .list()
      .then(({ events }) => {
        if (active) {
          setSnapshot({ attempt, events, error: null });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setSnapshot({ attempt, events: [], error: messageFor(error) });
        }
      });

    return () => {
      active = false;
    };
  }, [enabled, attempt]);

  const current = enabled && snapshot?.attempt === attempt ? snapshot : null;

  const status: EventsLoadStatus = !enabled
    ? "idle"
    : current === null
      ? "loading"
      : current.error
        ? "error"
        : "ready";

  const reload = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  return {
    status,
    events: current?.events ?? [],
    error: current?.error ?? null,
    reload,
  };
}
