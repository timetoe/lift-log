import type { RestTimerState } from '../data/types';

/** Timer state is an end timestamp, so it stays correct after backgrounding/locking. */
export function startRest(durationSeconds: number, now = Date.now()): RestTimerState {
  return { endsAt: new Date(now + durationSeconds * 1000).toISOString(), durationSeconds };
}

export function remainingMs(rest: RestTimerState, now = Date.now()): number {
  return Math.max(0, Date.parse(rest.endsAt) - now);
}

export function remainingSeconds(rest: RestTimerState, now = Date.now()): number {
  return Math.ceil(remainingMs(rest, now) / 1000);
}

/** ±15s. Never moves the end before "now". */
export function adjustRest(rest: RestTimerState, deltaSeconds: number, now = Date.now()): RestTimerState {
  const end = Math.max(now, Date.parse(rest.endsAt) + deltaSeconds * 1000);
  return {
    endsAt: new Date(end).toISOString(),
    durationSeconds: Math.max(0, rest.durationSeconds + deltaSeconds),
  };
}
