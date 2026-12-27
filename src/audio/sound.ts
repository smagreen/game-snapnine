// Sounds made in code with Web Audio, no sound files (spec §8).
// Browsers only allow audio after a touch or click, so unlock() is called
// from input handlers. Every sound is a no-op while muted or before unlock.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;

export function setSoundEnabled(on: boolean): void {
  enabled = on;
}

export function soundEnabled(): boolean {
  return enabled;
}

let played = 0;

/**
 * Create or resume the audio context. Must run inside a user gesture.
 * iOS is strict: it only starts audio output from gestures such as touchend
 * or click (not touchstart), and only once something actually plays inside
 * the gesture, so a one-sample silent buffer is played each time until the
 * context is running. iOS can also leave the context "interrupted" after a
 * call, a notification or the app going to the background; the next gesture
 * resumes it.
 */
export function unlock(): void {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
    }
    if (ctx.state !== 'running') {
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, 22050);
      silent.connect(ctx.destination);
      silent.start(0);
      void ctx.resume().catch(() => {});
    }
  } catch {
    ctx = null; // no audio on this device; play silently
  }
}

/** Unlock audio on every kind of gesture iOS and other browsers accept. */
export function installUnlock(target: Document = document): void {
  for (const type of ['touchend', 'pointerup', 'mouseup', 'click', 'keydown']) {
    target.addEventListener(type, unlock, { capture: true, passive: true });
  }
}

/** For the ?debug=audio status line. */
export function audioStatus(): string {
  if (!ctx) return 'audio: not started (tap the screen)';
  return `audio: ${ctx.state} · ${ctx.sampleRate} Hz · sounds played ${played} · sound ${enabled ? 'on' : 'off'}`;
}

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  /** Frequency to slide to by the end. */
  glide?: number;
}

function tone(freq: number, at: number, dur: number, o: ToneOpts = {}): void {
  if (!ctx || !master || !enabled || ctx.state !== 'running') return;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (o.glide) osc.frequency.exponentialRampToValueAtTime(o.glide, t0 + dur);
  const peak = o.gain ?? 0.2;
  const attack = o.attack ?? 0.005;
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
  played++;
}

// A major pentatonic scale from C5, so any run of notes sounds sweet.
const PENTA = [0, 2, 4, 7, 9];
const note = (step: number, base = 523.25) =>
  base * 2 ** ((PENTA[((step % 5) + 5) % 5]! + 12 * Math.floor(step / 5)) / 12);

/** Picking a piece up: a light, quiet tick. */
export function sfxPickup(): void {
  tone(880, 0, 0.05, { type: 'triangle', gain: 0.05 });
}

/** A piece landing: a soft wooden thock. */
export function sfxPlace(): void {
  tone(190, 0, 0.11, { gain: 0.32, glide: 110 });
  tone(1200, 0, 0.025, { type: 'triangle', gain: 0.04 });
}

/** A drop that didn't fit: a low, gentle bump. */
export function sfxMiss(): void {
  tone(150, 0, 0.14, { gain: 0.14, glide: 95 });
}

/** A clear: a rising chime. More lines or boxes start it higher and add notes. */
export function sfxClear(clears: number): void {
  const start = (clears - 1) * 2;
  const count = Math.min(2 + clears, 6);
  for (let k = 0; k < count; k++) {
    const f = note(start + k);
    tone(f, k * 0.065, 0.5, { gain: 0.16, attack: 0.008 });
    tone(f * 2, k * 0.065, 0.3, { gain: 0.04, attack: 0.008 });
  }
}

/** A streak, board clear or new best: a bright sparkle. */
export function sfxSparkle(): void {
  for (let k = 0; k < 7; k++) {
    tone(note(10 + ((k * 3) % 8)), 0.18 + k * 0.045, 0.28, { type: 'triangle', gain: 0.07 });
  }
}

/** Game over: two falling tones. */
export function sfxOver(): void {
  tone(392, 0, 0.45, { type: 'triangle', gain: 0.16, glide: 330 });
  tone(262, 0.28, 0.8, { type: 'triangle', gain: 0.16, glide: 196 });
}
