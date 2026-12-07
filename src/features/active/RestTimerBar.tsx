import { useEffect, useRef } from 'react';
import { beep } from '../../lib/audio';
import { formatClock } from '../../lib/format';
import { adjustRest, remainingMs } from '../../lib/timer';
import { useActive, useSettings } from '../../state/stores';
import { useNow } from './useNow';

/** Sticky bottom bar. Remaining time is derived from `endsAt`, so it survives backgrounding. */
export function RestTimerBar() {
  const rest = useActive((s) => s.record?.rest ?? null);
  const setRest = useActive((s) => s.setRest);
  const soundEnabled = useSettings((s) => s.settings.soundEnabled);
  const now = useNow(250, !!rest);
  const firedFor = useRef<string | null>(null);

  const ms = rest ? remainingMs(rest, now) : 0;

  useEffect(() => {
    if (!rest || ms > 0 || firedFor.current === rest.endsAt) return;
    firedFor.current = rest.endsAt;
    const lateBy = now - Date.parse(rest.endsAt);
    // Only beep if we're on time and visible (no beeping minutes late after unlocking).
    if (soundEnabled && lateBy < 3000 && document.visibilityState === 'visible') beep();
  }, [rest, ms, now, soundEnabled]);

  if (!rest) return null;
  const over = ms <= 0;
  const overSeconds = Math.floor(Math.max(0, now - Date.parse(rest.endsAt)) / 1000);
  const pct = over || rest.durationSeconds <= 0 ? 0 : Math.min(100, (ms / 1000 / rest.durationSeconds) * 100);

  return (
    <div className={`rest-bar${over ? ' over' : ''}`} role="timer" aria-live="off">
      <div className="rest-progress" style={{ width: `${pct}%` }} />
      <button className="rest-btn" onClick={() => setRest(adjustRest(rest, -15))} aria-label="Subtract 15 seconds">
        −15s
      </button>
      <div className="rest-time">
        <span className="rest-label">Rest</span>
        <span className="rest-count">{over ? `+${formatClock(overSeconds)}` : formatClock(Math.ceil(ms / 1000))}</span>
      </div>
      <button className="rest-btn" onClick={() => setRest(adjustRest(rest, 15))} aria-label="Add 15 seconds">
        +15s
      </button>
      <button className="rest-btn rest-skip" onClick={() => setRest(null)}>
        Skip
      </button>
    </div>
  );
}
