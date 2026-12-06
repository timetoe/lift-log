// Web Audio beep. iOS requires the AudioContext to be created/resumed inside a user gesture,
// so we unlock it on taps. Sound only plays while the app is in the foreground.

type AC = typeof AudioContext;
let ctx: AudioContext | null = null;

function getCtor(): AC | undefined {
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AC }).webkitAudioContext;
}

export function unlockAudio(): void {
  const Ctor = getCtor();
  if (!Ctor) return;
  if (!ctx) ctx = new Ctor();
  if (ctx.state !== 'running') {
    ctx.resume().catch(() => {});
    // Play a silent buffer — required on iOS to fully unlock output.
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  }
}

export function installAudioUnlock(): void {
  const handler = () => unlockAudio();
  document.addEventListener('touchend', handler, { passive: true });
  document.addEventListener('click', handler);
}

/** Three short beeps. */
export function beep(): void {
  if (!ctx) unlockAudio();
  if (!ctx) return;
  const c = ctx;
  if (c.state !== 'running') c.resume().catch(() => {});
  const t0 = c.currentTime + 0.02;
  for (let i = 0; i < 3; i++) {
    const start = t0 + i * 0.22;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = i === 2 ? 1175 : 880;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.5, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
    osc.connect(gain).connect(c.destination);
    osc.start(start);
    osc.stop(start + 0.18);
  }
}
