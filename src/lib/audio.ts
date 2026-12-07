// Web Audio beep. iOS requires the AudioContext to be created/resumed inside a user gesture,
// so we unlock it on taps. Sound only plays while the app is in the foreground.

type AC = typeof AudioContext;
let ctx: AudioContext | null = null;

// Mobile Safari mutes Web Audio when the ringer switch is silent, but HTMLAudioElement playback
// is not muted. So the primary path is a generated WAV played through an <audio> element, which
// is "unlocked" (play+pause) inside a user gesture. Web Audio remains as a fallback.
let el: HTMLAudioElement | null = null;
let elUnlocked = false;

function makeWavUrl(): string {
  const rate = 22050;
  const total = Math.floor(rate * 0.7);
  const pcm = new Int16Array(total);
  for (let i = 0; i < 3; i++) {
    const startS = Math.floor(i * 0.22 * rate);
    const len = Math.floor(0.16 * rate);
    const f = i === 2 ? 1175 : 880;
    for (let n = 0; n < len && startS + n < total; n++) {
      const env = Math.min(1, n / (0.01 * rate)) * Math.pow(1 - n / len, 2);
      pcm[startS + n] = Math.sin((2 * Math.PI * f * n) / rate) * env * 0.6 * 32767;
    }
  }
  const buf = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(buf);
  const w = (o: number, str: string) => [...str].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true);
  v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  new Int16Array(buf, 44).set(pcm);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

function getEl(): HTMLAudioElement {
  if (!el) {
    el = new Audio(makeWavUrl());
    el.preload = 'auto';
  }
  return el;
}

function getCtor(): AC | undefined {
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AC }).webkitAudioContext;
}

export function unlockAudio(): void {
  try {
    // iOS 17+: treat as playback audio so it ignores the silent switch.
    const nav = navigator as unknown as { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = 'playback';
  } catch { /* ignore */ }
  if (!elUnlocked) {
    const a = getEl();
    a.muted = true;
    a.play()
      .then(() => {
        a.pause();
        a.currentTime = 0;
        a.muted = false;
        elUnlocked = true;
      })
      .catch(() => { a.muted = false; });
  }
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
  if (elUnlocked) {
    const a = getEl();
    a.currentTime = 0;
    a.volume = 1;
    a.play().catch(() => beepWebAudio());
    return;
  }
  beepWebAudio();
}

function beepWebAudio(): void {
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
