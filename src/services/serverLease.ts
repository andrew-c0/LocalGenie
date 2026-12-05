import { useToolJobStore } from "../stores/toolJobStore";
import { waitingForToolPhase } from "../utils/appToolPhase";
import {
  canRead,
  canWrite,
  IDLE_LEASE,
  isHeldExclusively,
  type LeaseState,
  readAcquired,
  readReleased,
  writeAbandoned,
  writeReleased,
  writeStarted,
  writeWaiting,
} from "../utils/serverLease";

/**
 * The lease on the GenieX server. Every request that generates on it holds the lease shared, so requests run together
 * as before. A tool swap that stops the server holds it exclusively, from the unload until its restore has finished.
 * While a swap holds it, a shared request waits (its conversation shows the wait), and a model load is refused.
 */

/** How often a waiting caller checks whether the user stopped it. */
export const LEASE_POLL_MS = 500;

let state: LeaseState = IDLE_LEASE;
/** Callers waiting for the lease to change. Each is woken by the next change, or by the poll interval. */
let wakers: Array<() => void> = [];

function setState(next: LeaseState): void {
  state = next;
  const pending = wakers;
  wakers = [];
  for (const wake of pending) wake();
}

/** Resolves at the next change of the lease, or after the poll interval, whichever comes first. */
function nextChange(): Promise<void> {
  return new Promise((resolve) => {
    const wake = () => {
      clearTimeout(timer);
      wakers = wakers.filter((item) => item !== wake);
      resolve();
    };
    const timer = setTimeout(wake, LEASE_POLL_MS);
    wakers.push(wake);
  });
}

/**
 * Takes the lease as soon as `tryTake` returns the new state, checking and taking it in one step so two callers cannot
 * both win. Resolves true when taken, false when `isStopped` is true first. `onWait` runs once, on the first wait.
 */
async function acquire(
  tryTake: (current: LeaseState) => LeaseState | null,
  isStopped: () => boolean,
  onWait: () => void,
): Promise<boolean> {
  let waited = false;
  for (;;) {
    const next = tryTake(state);
    if (next) {
      setState(next);
      return true;
    }
    if (isStopped()) return false;
    if (!waited) {
      waited = true;
      onWait();
    }
    await nextChange();
  }
}

/**
 * Takes the server shared, for one request of a conversation. While a swap holds or is waiting for the server, the
 * conversation shows the wait as its phase. Resolves true when taken, false when `isStopped` became true first.
 * Release with `releaseShared`.
 */
export async function acquireShared(
  sessionId: string,
  isStopped: () => boolean = () => false,
): Promise<boolean> {
  let waited = false;
  const taken = await acquire(
    (current) => (canRead(current) ? readAcquired(current) : null),
    isStopped,
    () => {
      waited = true;
      useToolJobStore.getState().setPhase(sessionId, waitingForToolPhase(state.writer));
    },
  );
  if (waited) useToolJobStore.getState().clearPhase(sessionId);
  return taken;
}

/**
 * Takes the server shared at once, or returns false when a swap holds or is waiting for it. Never waits, so a user's
 * action can be refused on the spot. Release with `releaseShared`.
 */
export function tryAcquireShared(): boolean {
  const next = canRead(state) ? readAcquired(state) : null;
  if (next === null) return false;
  setState(next);
  return true;
}

export function releaseShared(): void {
  setState(readReleased(state));
}

/**
 * Takes the server exclusively, for a swap. It waits for the shared requests to finish (`onWait` runs then), and new
 * shared requests wait behind it. Resolves true when taken, false when `isStopped` became true first. Release with
 * `releaseExclusive`.
 */
export async function acquireExclusive(
  label: string,
  isStopped: () => boolean,
  onWait: () => void = () => undefined,
): Promise<boolean> {
  setState(writeWaiting(state));
  const taken = await acquire(
    (current) => (canWrite(current) ? writeStarted(current, label) : null),
    isStopped,
    onWait,
  );
  if (!taken) setState(writeAbandoned(state));
  return taken;
}

export function releaseExclusive(): void {
  setState(writeReleased(state));
}

/** True while a swap holds the server. A model load or an unload must then wait or be refused. */
export function isToolHoldingServer(): boolean {
  return isHeldExclusively(state);
}
