import type { LoggedSet, TrackingType, Units } from '../data/types';

export function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

export function formatWeight(w: number | undefined, units: Units): string {
  return w == null ? '—' : `${fmtNum(w)}${units}`;
}

/** 75 → "1:15" */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** Elapsed workout time: "12:34" or "1:02:03" */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  return h ? `${h}:${mm}:${String(s).padStart(2, '0')}` : `${mm}:${String(s).padStart(2, '0')}`;
}

/** Duration summary: "48m", "1h 05m" */
export function formatDuration(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(mins / 60);
  return h ? `${h}h ${String(mins % 60).padStart(2, '0')}m` : `${mins}m`;
}

export function formatSet(s: LoggedSet, t: TrackingType, units: Units): string {
  if (t === 'time') return formatClock(s.seconds ?? 0);
  if (t === 'reps_only' || s.weight == null) return `${s.reps ?? 0} reps${s.weight ? ` +${formatWeight(s.weight, units)}` : ''}`;
  return `${formatWeight(s.weight, units)} × ${s.reps ?? 0}`;
}

/** Compact summary for "Last: 3×8 @ 60kg" */
export function summarizeSets(sets: LoggedSet[], t: TrackingType, units: Units): string {
  if (sets.length === 0) return '';
  const n = sets.length;
  if (t === 'time') {
    const secs = sets.map((s) => s.seconds ?? 0);
    return secs.every((x) => x === secs[0]) ? `${n}×${formatClock(secs[0])}` : secs.map(formatClock).join(', ');
  }
  const reps = sets.map((s) => s.reps ?? 0);
  const sameReps = reps.every((r) => r === reps[0]);
  const ws = sets.map((s) => s.weight);
  if (t === 'reps_only' || ws.every((w) => w == null)) return sameReps ? `${n}×${reps[0]}` : reps.join(', ');
  const sameW = ws.every((w) => w === ws[0]);
  if (sameW && sameReps) return `${n}×${reps[0]} @ ${formatWeight(ws[0], units)}`;
  if (sameW) return `${reps.join(', ')} @ ${formatWeight(ws[0], units)}`;
  return sets.map((s) => `${s.weight != null ? fmtNum(s.weight) : '—'}×${s.reps ?? 0}`).join(', ') + ` ${units}`;
}

/** Heaviest set (then most reps); reps_only → most reps; time → longest. */
export function bestSet(sets: LoggedSet[], t: TrackingType): LoggedSet | undefined {
  let best: LoggedSet | undefined;
  for (const s of sets) {
    if (!best) {
      best = s;
      continue;
    }
    if (t === 'time') {
      if ((s.seconds ?? 0) > (best.seconds ?? 0)) best = s;
    } else if (t === 'reps_only') {
      if ((s.reps ?? 0) > (best.reps ?? 0)) best = s;
    } else {
      const w = s.weight ?? 0;
      const bw = best.weight ?? 0;
      if (w > bw || (w === bw && (s.reps ?? 0) > (best.reps ?? 0))) best = s;
    }
  }
  return best;
}

const DAY = 86400000;

export function daysSince(iso: string | undefined, now = Date.now()): number | undefined {
  if (!iso) return undefined;
  return Math.floor((now - Date.parse(iso)) / DAY);
}

export function formatDate(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };
  if (d.getFullYear() !== now.getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString(undefined, opts);
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function formatMonth(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function relativeDays(iso: string | undefined): string {
  const d = daysSince(iso);
  if (d == null) return 'never';
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  return `${d} days ago`;
}

export function localDateStamp(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
