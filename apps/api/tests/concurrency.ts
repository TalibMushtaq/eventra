import type { PrismaClient } from "@prisma/client";
import { expect } from "vitest";

const POLL_INTERVAL_MS = 10;

/**
 * Prove two clients have distinct backends.
 *
 * Client-level independence is necessary but not sufficient; races also assert
 * that the blocked requests are separate backends (see waitForBlockedRequests).
 */
export async function expectIndependentConnections(
  firstDb: PrismaClient,
  secondDb: PrismaClient,
): Promise<void> {
  const [first] = await firstDb.$queryRaw<Array<{ pid: number }>>`
    SELECT pg_backend_pid() AS pid
  `;
  const [second] = await secondDb.$queryRaw<Array<{ pid: number }>>`
    SELECT pg_backend_pid() AS pid
  `;

  expect(first?.pid).toBeTypeOf("number");
  expect(second?.pid).toBeTypeOf("number");
  expect(first?.pid).not.toBe(second?.pid);
}

/** Read PostgreSQL's clock so tests agree with the eligibility decision. */
export async function readDatabaseClock(db: PrismaClient): Promise<Date> {
  const [row] = await db.$queryRaw<Array<{ now: Date }>>`
    SELECT clock_timestamp() AS now
  `;

  if (!row) {
    throw new Error("clock_timestamp() returned no row");
  }

  return row.now;
}

export interface HeldEventLock {
  /** Backend pid holding the row lock. */
  holderPid: number;
  /** Resolve to let the transaction commit and release the lock. */
  release: () => void;
  /** Settles once the lock is released and the transaction commits. */
  transaction: Promise<unknown>;
}

/**
 * Hold the event row lock in its own transaction.
 *
 * Callers start requests, wait for them to block behind this pid, and only then
 * release, which makes the overlap deterministic instead of a timing guess.
 * Keep the hold well under Prisma's 5 s interactive transaction timeout.
 */
export async function holdEventLock(
  locker: PrismaClient,
  eventId: string,
): Promise<HeldEventLock> {
  let release: () => void = () => undefined;
  const releaseRequested = new Promise<void>((resolve) => {
    release = resolve;
  });

  let announceHeld: (pid: number) => void = () => undefined;
  const lockHeld = new Promise<number>((resolve) => {
    announceHeld = resolve;
  });

  const transaction = locker.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<Array<{ pid: number }>>`
      SELECT pg_backend_pid() AS pid
    `;
    // Same row and lock mode the mutation paths use.
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${eventId}::uuid FOR UPDATE`;

    if (!row) {
      throw new Error("could not read the locker backend pid");
    }

    announceHeld(row.pid);
    await releaseRequested;
  });

  return {
    holderPid: await lockHeld,
    release: () => release(),
    transaction,
  };
}

/**
 * Wait until `expected` distinct backends are blocked behind the holder.
 *
 * PostgreSQL queues row-lock waiters: the second waiter may be blocked by the
 * first rather than directly by the holder, so the holder's blocked set is
 * closed transitively. Counting distinct pids proves the requests run on
 * separate connections rather than as two statements on one backend.
 */
export async function waitForBlockedRequests(
  observer: PrismaClient,
  holderPid: number,
  expected: number,
  budgetMs = 2_000,
): Promise<number> {
  const deadline = Date.now() + budgetMs;
  let waiters = 0;

  while (Date.now() < deadline) {
    const rows = await observer.$queryRaw<
      Array<{ pid: number; blockers: number[] }>
    >`
      SELECT pid, pg_blocking_pids(pid) AS blockers
      FROM pg_stat_activity
      WHERE wait_event_type = 'Lock'
        AND datname = current_database()
    `;

    const blocked = new Set<number>([holderPid]);
    let changed = true;

    while (changed) {
      changed = false;

      for (const row of rows) {
        if (blocked.has(row.pid)) {
          continue;
        }

        if (row.blockers.some((pid) => blocked.has(pid))) {
          blocked.add(row.pid);
          changed = true;
        }
      }
    }

    waiters = blocked.size - 1;

    if (waiters >= expected) {
      return waiters;
    }

    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }

  throw new Error(
    `expected ${expected} request(s) blocked behind pid ${holderPid}, saw ${waiters}`,
  );
}

/** Wait until PostgreSQL's clock passes an instant, matching service time. */
export async function waitForDatabaseClock(
  db: PrismaClient,
  instantMs: number,
  budgetMs = 5_000,
): Promise<void> {
  const deadline = Date.now() + budgetMs;

  while (Date.now() < deadline) {
    if ((await readDatabaseClock(db)).getTime() >= instantMs) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 20));
  }

  throw new Error("database clock did not reach the target instant in time");
}
