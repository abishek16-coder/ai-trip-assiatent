"use client";

/**
 * Tiny Web Audio sound palette for the landing intro.
 *
 * Everything is synthesised in the browser (no audio files to download or
 * licence) and kept deliberately soft. Browsers block audio until a gesture:
 * callers get `false` from the first attempt and can retry on pointer/key.
 */

const STORAGE_KEY = "payanam.sound";

type AudioContextCtor = typeof AudioContext;

let context: AudioContext | null = null;

export function isSoundEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    // Storage can be unavailable (private mode); sound still works in-session.
  }
}

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (context) return context;
  const Ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    context = new Ctor();
    return context;
  } catch {
    return null;
  }
}

async function ensureRunning(ctx: AudioContext): Promise<boolean> {
  if (ctx.state === "running") return true;
  try {
    // If autoplay is blocked, resume() stays pending until the next gesture;
    // don't hold the caller hostage waiting for that.
    await Promise.race([
      ctx.resume(),
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, 120);
      }),
    ]);
  } catch {
    // Ignore and report current state.
  }
  // Re-read through a helper: TS control-flow narrows the pre-await state.
  return isRunningState(ctx.state);
}

function isRunningState(state: AudioContextState): boolean {
  return state === "running";
}

function noiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function note(
  ctx: AudioContext,
  destination: AudioNode,
  options: {
    frequency: number;
    start: number;
    duration: number;
    gain: number;
    type?: OscillatorType;
    targetFrequency?: number;
  },
): void {
  const osc = ctx.createOscillator();
  const envelope = ctx.createGain();
  osc.type = options.type ?? "sine";
  osc.frequency.setValueAtTime(options.frequency, options.start);
  if (options.targetFrequency) {
    osc.frequency.exponentialRampToValueAtTime(options.targetFrequency, options.start + options.duration);
  }
  envelope.gain.setValueAtTime(0.0001, options.start);
  envelope.gain.exponentialRampToValueAtTime(options.gain, options.start + 0.035);
  envelope.gain.exponentialRampToValueAtTime(0.0001, options.start + options.duration);
  osc.connect(envelope);
  envelope.connect(destination);
  osc.start(options.start);
  osc.stop(options.start + options.duration + 0.05);
}

function whoosh(
  ctx: AudioContext,
  destination: AudioNode,
  options: { start: number; duration: number; gain: number; from: number; to: number },
): void {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx, options.duration + 0.15);

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(options.from, options.start);
  filter.frequency.exponentialRampToValueAtTime(options.to, options.start + options.duration);

  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0.0001, options.start);
  envelope.gain.exponentialRampToValueAtTime(options.gain, options.start + options.duration * 0.35);
  envelope.gain.exponentialRampToValueAtTime(0.0001, options.start + options.duration);

  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(destination);
  source.start(options.start);
  source.stop(options.start + options.duration + 0.1);
}

/**
 * Opening chime: a warm ascending arpeggio with an airy travel whoosh.
 * Returns true when the browser let audio start (no gesture needed yet).
 */
export async function playIntroChime(): Promise<boolean> {
  const ctx = getContext();
  if (!ctx) return false;
  if (!(await ensureRunning(ctx))) return false;

  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);

  const t = ctx.currentTime + 0.04;
  whoosh(ctx, master, { start: t, duration: 1.35, gain: 0.09, from: 380, to: 1800 });

  // G major add9 arpeggio — bright, open, hopeful.
  const notes = [392.0, 587.33, 783.99, 1174.66];
  notes.forEach((frequency, index) => {
    note(ctx, master, {
      frequency,
      start: t + 0.12 + index * 0.18,
      duration: 1.5 - index * 0.15,
      gain: index === notes.length - 1 ? 0.045 : 0.085,
      type: "sine",
    });
    note(ctx, master, {
      frequency: frequency / 2,
      start: t + 0.12 + index * 0.18,
      duration: 0.9,
      gain: 0.025,
      type: "triangle",
    });
  });

  // Soft low swell underneath.
  note(ctx, master, {
    frequency: 130.81,
    start: t,
    duration: 2.1,
    gain: 0.07,
    type: "sine",
    targetFrequency: 196.0,
  });

  return true;
}

/** Short airy lift as the intro curtain rises. */
export async function playExitWhoosh(): Promise<boolean> {
  const ctx = getContext();
  if (!ctx) return false;
  if (!(await ensureRunning(ctx))) return false;

  const master = ctx.createGain();
  master.gain.value = 0.45;
  master.connect(ctx.destination);

  const t = ctx.currentTime + 0.02;
  whoosh(ctx, master, { start: t, duration: 0.75, gain: 0.1, from: 700, to: 2600 });
  note(ctx, master, {
    frequency: 523.25,
    start: t + 0.02,
    duration: 0.55,
    gain: 0.05,
    type: "sine",
    targetFrequency: 783.99,
  });
  return true;
}

/** Soft two-note confirmation for actions after the intro. */
export async function playTapSound(): Promise<boolean> {
  const ctx = getContext();
  if (!ctx) return false;
  if (!(await ensureRunning(ctx))) return false;

  const master = ctx.createGain();
  master.gain.value = 0.35;
  master.connect(ctx.destination);

  const t = ctx.currentTime + 0.01;
  note(ctx, master, { frequency: 880.0, start: t, duration: 0.16, gain: 0.07, type: "sine" });
  note(ctx, master, { frequency: 1318.51, start: t + 0.07, duration: 0.22, gain: 0.045, type: "sine" });
  return true;
}
