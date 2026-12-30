"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { SkipForward, Volume2, VolumeX } from "lucide-react";
import { PayanamLogo } from "@/components/payanam-logo";
import {
  isSoundEnabled,
  playExitWhoosh,
  playIntroChime,
  playTapSound,
  setSoundEnabled,
} from "@/lib/landing-sound";

const BRAND = "PAYANAM";
const GLYPHS = "ABCDEFGHIKLMNOPRSTUVY";
const STOPS = ["Chennai", "Mahabalipuram", "Thanjavur", "Madurai", "Kanyakumari"];
const INTRO_MIN_MS = 2200;
const INTRO_MAX_MS = 3600;
const EXIT_MS = 780;

type Phase = "playing" | "leaving" | "done";

/* Sound effects, synthesised with Web Audio (no audio files needed). */
let audio: AudioContext | null = null;
let muted = false;

function ready() {
  return !muted && audio?.state === "running" ? audio : null;
}

function tone(freq: number, dur: number, vol: number, type: OscillatorType = "sine", delay = 0, endFreq = freq) {
  const ctx = ready();
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

function noise(dur: number, vol: number, from: number, to: number) {
  const ctx = ready();
  if (!ctx) return;
  const t = ctx.currentTime;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t);
}

const sfx = {
  flap: () => noise(0.03, 0.12, 2500, 1800),
  land: () => tone(220, 0.07, 0.08, "triangle"),
  stop: (i: number) => tone([523, 587, 659, 784, 1047][i], 0.35, 0.09),
  stamp: () => {
    tone(140, 0.25, 0.35, "sine", 0, 45);
    noise(0.08, 0.3, 900, 300);
  },
  horn: () => [311, 370].forEach((f) => tone(f, 0.45, 0.04, "sawtooth")),
  tear: () => noise(0.5, 0.35, 600, 5000),
};

/** One cell of a station departure board: shuffles, then lands on its letter. */
function FlapCell({ letter, index }: { letter: string; index: number }) {
  const [char, setChar] = useState(letter);

  useEffect(() => {
    let ticks = 0;
    const total = 7 + index * 2;
    const timer = window.setInterval(() => {
      ticks += 1;
      if (ticks >= total) {
        window.clearInterval(timer);
        setChar(letter);
        sfx.land();
      } else {
        if (index === BRAND.length - 1) sfx.flap();
        setChar(GLYPHS[(ticks * 5 + index * 3) % GLYPHS.length]);
      }
    }, 75);
    return () => window.clearInterval(timer);
  }, [letter, index]);

  return (
    <span className="pyn-cell" style={{ "--i": index } as CSSProperties}>
      <span key={char} className="pyn-flap">{char}</span>
    </span>
  );
}

/**
 * Opening sequence: a journey ticket is issued over a kolam night sky,
 * then torn along its perforation to reveal the page (and the globe) behind.
 */
export function LandingIntro() {
  const [phase, setPhase] = useState<Phase>("playing");
  const [soundOn, setSoundOn] = useState(true);
  const soundRef = useRef(true);
  const requestExitRef = useRef<() => void>(() => { });

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const storedSound = isSoundEnabled();
    soundRef.current = storedSound;
    muted = !storedSound;

    if (reducedMotion) {
      const doneTimer = window.setTimeout(() => setPhase("done"), 0);
      return () => window.clearTimeout(doneTimer);
    }

    audio ??= new AudioContext();
    const unlock = () => void audio?.resume();
    unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    const cues = [
      ...STOPS.map((_, i) => window.setTimeout(() => sfx.stop(i), 250 + i * 500)),
      window.setTimeout(sfx.stamp, 2100),
      window.setTimeout(sfx.horn, 150),
    ];

    const soundUiTimer = window.setTimeout(() => setSoundOn(storedSound), 0);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    let leaving = false;
    let minElapsed = false;
    let globeReady = false;
    let finishTimer = 0;

    const startExit = () => {
      if (leaving) return;
      leaving = true;
      setPhase("leaving");
      cues.forEach((id) => window.clearTimeout(id));
      sfx.tear();
      if (soundRef.current) void playExitWhoosh();
      finishTimer = window.setTimeout(() => {
        document.body.style.overflow = previousOverflow;
        setPhase("done");
      }, EXIT_MS);
    };
    requestExitRef.current = startExit;

    const maybeExit = () => {
      if (minElapsed && globeReady) startExit();
    };
    const onGlobeReady = () => {
      globeReady = true;
      maybeExit();
    };
    window.addEventListener("payanam:globe-ready", onGlobeReady);

    const minTimer = window.setTimeout(() => {
      minElapsed = true;
      if (document.documentElement.dataset.globeReady === "true") globeReady = true;
      maybeExit();
    }, INTRO_MIN_MS);
    const maxTimer = window.setTimeout(startExit, INTRO_MAX_MS);

    // Try sound immediately; retry on the first gesture if autoplay is blocked.
    let gestureHandler: (() => void) | null = null;
    const removeGestureHandler = () => {
      if (!gestureHandler) return;
      window.removeEventListener("pointerdown", gestureHandler);
      window.removeEventListener("keydown", gestureHandler);
      gestureHandler = null;
    };
    if (storedSound) {
      gestureHandler = () => {
        if (leaving || !soundRef.current) return;
        removeGestureHandler();
        void playIntroChime();
      };
      window.addEventListener("pointerdown", gestureHandler);
      window.addEventListener("keydown", gestureHandler);
      void playIntroChime().then((played) => {
        if (played) removeGestureHandler();
      });
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") startExit();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      cues.forEach((id) => window.clearTimeout(id));
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.clearTimeout(soundUiTimer);
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
      window.clearTimeout(finishTimer);
      window.removeEventListener("payanam:globe-ready", onGlobeReady);
      window.removeEventListener("keydown", onKeyDown);
      removeGestureHandler();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  function handleToggleSound(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    const next = !soundOn;
    setSoundOn(next);
    soundRef.current = next;
    muted = !next;
    void audio?.resume();
    setSoundEnabled(next);
    if (next) void playTapSound();
  }

  if (phase === "done") return null;

  return (
    <div
      className="pyn"
      data-leaving={phase === "leaving"}
      role="dialog"
      aria-modal="true"
      aria-label="Payanam introduction"
      data-testid="landing-intro"
      onPointerMove={(e) => {
        const el = e.currentTarget;
        el.style.setProperty("--rx", `${(0.5 - e.clientY / window.innerHeight) * 8}deg`);
        el.style.setProperty("--ry", `${(e.clientX / window.innerWidth - 0.5) * 10}deg`);
      }}
    >
      <style>{CSS}</style>
      <div className="pyn-sky pyn-sky--top" aria-hidden="true" />
      <div className="pyn-sky pyn-sky--bottom" aria-hidden="true" />

      <div className="pyn-controls">
        <button
          type="button"
          onClick={handleToggleSound}
          onPointerDown={(e) => e.stopPropagation()}
          className="pyn-btn"
          aria-pressed={soundOn}
          aria-label={soundOn ? "Mute intro sound" : "Play intro sound"}
          data-testid="intro-sound-toggle"
        >
          {soundOn ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
          {soundOn ? "Sound on" : "Sound off"}
        </button>
        <button
          type="button"
          onClick={() => requestExitRef.current()}
          onPointerDown={(e) => e.stopPropagation()}
          className="pyn-btn"
          aria-label="Skip intro"
          data-testid="intro-skip"
        >
          <SkipForward size={15} aria-hidden="true" /> Skip
        </button>
      </div>

      {[0, 1, 2].map((i) => (
        <i key={i} className="pyn-star" style={{ "--i": i } as CSSProperties} aria-hidden="true" />
      ))}

      <div className="pyn-ticket">
        <div className="pyn-main">
          <div className="pyn-head">
            <PayanamLogo className="size-12 rounded-xl" />
            <p className="font-heading">
              Unga payanam, engal plan
              <small>Your journey, our plan.</small>
            </p>
          </div>

          <p className="pyn-board">
            <span className="sr-only">Payanam</span>
            <span aria-hidden="true" className="pyn-cells">
              {BRAND.split("").map((letter, i) => (
                <FlapCell key={i} letter={letter} index={i} />
              ))}
            </span>
          </p>

          <div className="pyn-track" aria-hidden="true">
            <span className="pyn-train">🚂</span>
            <ol className="pyn-route">
              {STOPS.map((stop, i) => (
                <li key={stop} style={{ "--i": i } as CSSProperties}>{stop}</li>
              ))}
            </ol>
          </div>
        </div>

        <div className="pyn-stub" aria-hidden="true">
          <p>From<b className="font-heading">You</b></p>
          <p>To<b className="font-heading">Anywhere</b></p>
          <span className="pyn-stamp">Ready to go</span>
          <span className="pyn-bars" />
        </div>
      </div>
      <span className="sr-only">Loading Payanam</span>
    </div>
  );
}

const CSS = `
.pyn{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:16px;overflow:hidden;color:#fdf6e3}
.pyn-sky{position:absolute;left:0;right:0;height:50.2%;transition:transform .7s cubic-bezier(.76,0,.24,1) .08s;
  background-color:#14124a;
  background-image:radial-gradient(#ffd66b55 1.5px,transparent 2px),radial-gradient(circle,transparent 15px,#ffffff12 16px,transparent 17px);
  background-size:44px 44px,44px 44px;background-position:center,center}
.pyn-sky--top{top:0}.pyn-sky--bottom{bottom:0}
.pyn-controls{position:absolute;z-index:2;top:max(16px,env(safe-area-inset-top));right:16px;display:flex;gap:8px}
.pyn-btn{display:flex;align-items:center;gap:6px;min-height:36px;padding:0 14px;border:1px solid #fdf6e344;border-radius:99px;font-size:13px;cursor:pointer}
.pyn-btn:hover{background:#fdf6e31a}.pyn-btn:focus-visible{outline:2px solid #ffd66b;outline-offset:2px}

.pyn-ticket{position:relative;z-index:1;display:flex;width:min(880px,100%);color:#14124a;filter:drop-shadow(0 30px 40px #0008);animation:pyn-issue .9s cubic-bezier(.2,.9,.25,1) both}
.pyn-main,.pyn-stub{background:#ffd66b;transition:transform .7s cubic-bezier(.6,0,.3,1),opacity .6s .15s}
.pyn-main{flex:1;min-width:0;padding:clamp(18px,3.5vw,32px);border-radius:20px 0 0 20px}
.pyn-stub{width:200px;display:flex;flex-direction:column;gap:14px;padding:24px 20px;border-left:3px dashed #14124a;border-radius:0 20px 20px 0;background:#ff6b57}
.pyn-head{display:flex;align-items:center;gap:14px}
.pyn-head p{font-size:clamp(1rem,3.4vw,1.35rem);font-weight:600;line-height:1.2}
.pyn-head small{display:block;font-size:.72em;font-weight:400;font-style:italic;opacity:.75}

.pyn-board{margin:clamp(18px,4vw,32px) 0}
.pyn-cells{display:flex;gap:clamp(3px,.8vw,7px);perspective:600px}
.pyn-cell{position:relative;flex:1;aspect-ratio:2/3;display:grid;place-items:center;border-radius:7px;background:#14124a;color:#fdf6e3;font:800 clamp(1.6rem,8vw,4.2rem)/1 ui-sans-serif,system-ui,sans-serif;overflow:hidden}
.pyn-cell::after{content:"";position:absolute;left:0;right:0;top:50%;height:2px;background:#0007}
.pyn-flap{display:block;transform-origin:50% 50%;animation:pyn-flip .075s ease-out}

.pyn-route{display:flex;justify-content:space-between;position:relative;list-style:none;margin:0;padding:0;font-size:clamp(9px,1.8vw,12px);font-weight:600}
.pyn-route::before,.pyn-route::after{content:"";position:absolute;top:5px;left:6px;right:6px;height:3px;background:#14124a33}
.pyn-route::after{background:#14124a;transform-origin:left;animation:pyn-drive 2s .25s linear both}
.pyn-route li{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;gap:6px}
.pyn-route li:first-child{align-items:flex-start}.pyn-route li:last-child{align-items:flex-end}
.pyn-route li::before{content:"";width:13px;height:13px;border:3px solid #14124a;border-radius:50%;background:#ffd66b;animation:pyn-arrive .3s calc(.25s + var(--i)*.5s) both}

.pyn-stub p{font-size:12px}
.pyn-stub b{display:block;font-size:1.6rem;line-height:1.1}
.pyn-stamp{align-self:center;padding:8px 12px;border:3px double #14124a;border-radius:8px;font-weight:800;font-size:14px;transform:rotate(-9deg);animation:pyn-stamp .35s 2s cubic-bezier(.2,1.6,.4,1) both}
.pyn-bars{margin-top:auto;height:34px;background:repeating-linear-gradient(90deg,#14124a 0 2px,transparent 2px 5px,#14124a 5px 9px,transparent 9px 11px)}

.pyn[data-leaving="true"]{pointer-events:none}
[data-leaving="true"] .pyn-main{transform:translate(-60vw,-12vh) rotate(-12deg);opacity:0}
[data-leaving="true"] .pyn-stub{transform:translate(45vw,18vh) rotate(22deg);opacity:0}
[data-leaving="true"] .pyn-sky--top{transform:translateY(-101%)}
[data-leaving="true"] .pyn-sky--bottom{transform:translateY(101%)}
[data-leaving="true"] .pyn-controls{opacity:0}

@media (max-width:640px){
  .pyn-ticket{flex-direction:column}
  .pyn-main{border-radius:20px 20px 0 0}
  .pyn-stub{width:auto;flex-direction:row;align-items:center;justify-content:space-between;border-left:0;border-top:3px dashed #14124a;border-radius:0 0 20px 20px}
  .pyn-bars{display:none}
  .pyn-route li:nth-child(even){font-size:0}
}
.pyn-ticket{transform-style:preserve-3d;rotate:0deg}
.pyn-main{position:relative;overflow:hidden}
.pyn:not([data-leaving="true"]) :is(.pyn-main,.pyn-stub){transform:perspective(1000px) rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg));transition:transform .2s}
.pyn-main::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(110deg,transparent 40%,#fff9 50%,transparent 60%);transform:translateX(-100%);animation:pyn-shine 1s 1.5s ease-in-out}
.pyn-track{position:relative;padding-top:26px}
.pyn-train{position:absolute;top:0;left:0;font-size:22px;line-height:1;animation:pyn-ride 2s .25s linear both}
.pyn-star{position:absolute;top:calc(8% + var(--i)*14%);left:calc(5% + var(--i)*30%);width:110px;height:2px;background:linear-gradient(90deg,transparent,#fdf6e3);opacity:0;animation:pyn-star 1.4s calc(.3s + var(--i)*.8s) ease-in infinite}
@keyframes pyn-shine{to{transform:translateX(100%)}}
@keyframes pyn-ride{from{left:0;transform:scaleX(-1)}to{left:calc(100% - 24px);transform:scaleX(-1)}}
@keyframes pyn-star{0%{opacity:0;transform:rotate(25deg) translateX(0)}30%{opacity:1}100%{opacity:0;transform:rotate(25deg) translateX(240px)}}
@keyframes pyn-issue{from{opacity:0;transform:translateY(60px) rotate(3deg)}to{opacity:1;transform:none}}
@keyframes pyn-flip{from{transform:rotateX(-85deg)}to{transform:none}}
@keyframes pyn-drive{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes pyn-arrive{from{background:#ffd66b;transform:scale(.6)}to{background:#ff6b57;transform:none}}
@keyframes pyn-stamp{from{opacity:0;transform:scale(2.4) rotate(8deg)}to{opacity:1;transform:rotate(-9deg)}}
`;