"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

const HeroGlobeCanvas = dynamic(() => import("./globe-canvas"), { ssr: false });

const TEXTURE_PATHS = [
  "/textures/earth_atmos_2048.jpg",
  "/textures/earth_normal_2048.jpg",
  "/textures/earth_specular_2048.jpg",
  "/textures/earth_clouds_1024.png",
  "/textures/earth_lights_2048.png",
];

/** Tells the landing intro that the globe is ready (or gave up to fallback). */
function markGlobeReady() {
  if (document.documentElement.dataset.globeReady === "true") return;
  document.documentElement.dataset.globeReady = "true";
  window.dispatchEvent(new Event("payanam:globe-ready"));
}

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    if (!gl) return false;
    // Release the probe context right away so it doesn't use up one of the
    // browser's limited WebGL contexts alongside the real renderer.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function isLowEndDevice(): boolean {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cores = typeof navigator.hardwareConcurrency === "number" ? navigator.hardwareConcurrency : 8;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return reduced || cores <= 2 || (typeof memory === "number" && memory <= 2);
}

/** Hand-drawn dotted globe used while loading, and as the permanent fallback. */
function StaticGlobe({ hidden }: { hidden?: boolean }) {
  return (
    <svg
      viewBox="28 28 504 504"
      className={`absolute inset-0 h-full w-full transition-opacity duration-1200 ease-out ${
        hidden ? "opacity-0" : "opacity-100"
      }`}
      aria-hidden="true"
      role="presentation"
    >
      <defs>
        <radialGradient id="rw-globe-body" cx="35%" cy="32%" r="72%">
          <stop offset="0" stopColor="#2E7BB5" />
          <stop offset="0.6" stopColor="#144B7A" />
          <stop offset="1" stopColor="#08243E" />
        </radialGradient>
        <radialGradient id="rw-globe-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0.66" stopColor="#38BDF8" stopOpacity="0.2" />
          <stop offset="0.82" stopColor="#38BDF8" stopOpacity="0.06" />
          <stop offset="1" stopColor="#38BDF8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="rw-globe-shade" cx="72%" cy="70%" r="72%">
          <stop offset="0.48" stopColor="#041526" stopOpacity="0" />
          <stop offset="1" stopColor="#041526" stopOpacity="0.62" />
        </radialGradient>
        <clipPath id="rw-globe-clip">
          <circle cx="280" cy="280" r="190" />
        </clipPath>
      </defs>

      <circle cx="280" cy="280" r="258" fill="url(#rw-globe-glow)" />
      <circle cx="280" cy="280" r="190" fill="url(#rw-globe-body)" />

      <g clipPath="url(#rw-globe-clip)">
        {/* Land masses — sunlit green continents */}
        <g fill="#4E9A54" opacity="0.92">
          <path d="M150 170 q34 -26 62 -2 q24 20 8 52 q-4 28 -22 42 q-6 34 -22 66 q-14 30 -28 18 q-10 -12 -2 -42 q8 -38 -4 -66 q-14 -30 -18 -44 q-4 -16 26 -24 z" />
          <path d="M246 132 q44 -22 76 6 q26 20 8 42 q-26 16 -36 44 q-4 40 -22 66 q-6 44 -26 74 q-16 22 -24 -6 q-4 -34 -16 -62 q-14 -38 -10 -66 q4 -32 10 -50 q10 -32 40 -48 z" />
          <path d="M330 114 q56 -14 92 20 q24 22 4 46 q-24 16 -48 28 q-26 20 -48 34 q-16 10 -22 -12 q-8 -26 4 -48 q-22 -22 -10 -42 q12 -20 28 -26 z" />
          <path d="M392 338 q32 -12 44 12 q10 26 -14 34 q-30 8 -38 -12 q-8 -20 8 -34 z" />
        </g>
        {/* Soft graticule */}
        <g fill="none" stroke="#f3ead7" strokeOpacity="0.09" strokeWidth="1">
          <ellipse cx="280" cy="280" rx="190" ry="58" />
          <ellipse cx="280" cy="280" rx="190" ry="120" />
          <ellipse cx="280" cy="280" rx="72" ry="190" />
          <ellipse cx="280" cy="280" rx="138" ry="190" />
        </g>
        <circle cx="280" cy="280" r="190" fill="url(#rw-globe-shade)" />
      </g>

      <circle cx="280" cy="280" r="190" fill="none" stroke="#f3e3bd" strokeOpacity="0.16" strokeWidth="1" />

      {/* Amber flight arcs */}
      <g fill="none" stroke="#efb64c" strokeLinecap="round">
        <path d="M232 198 Q 300 96 392 180" strokeWidth="1.8" strokeOpacity="0.85" />
        <path d="M246 210 Q 210 300 300 372" strokeWidth="1.6" strokeOpacity="0.72" />
        <path d="M300 372 Q 372 330 404 248" strokeWidth="1.4" strokeOpacity="0.55" strokeDasharray="4 7" />
      </g>
      <g fill="#ffd47f">
        <circle cx="232" cy="198" r="4" />
        <circle cx="392" cy="180" r="4" />
        <circle cx="300" cy="372" r="4" />
        <circle cx="404" cy="248" r="3.2" />
      </g>
    </svg>
  );
}

/**
 * WebGL hero globe with graceful degradation:
 * - lazy-loads Three.js only on capable devices after mount
 * - falls back to the static SVG globe when WebGL is missing, on low-end
 *   devices, or when the visitor prefers reduced motion
 * - swaps to the live canvas with a soft cross-fade once the first frame is up
 */
export function HeroGlobe() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<"fallback" | "webgl">("fallback");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.globeReady = "false";
    let cancelled = false;
    let idleId: number | undefined;
    let timer: number | undefined;

    // Warm the browser cache for every planetary map immediately, in parallel
    // with the Three.js chunk, so the first textured frame arrives sooner.
    TEXTURE_PATHS.forEach((src) => {
      const preload = new Image();
      preload.decoding = "async";
      preload.src = src;
    });

    const init = () => {
      if (cancelled) return;
      if (!isLowEndDevice() && supportsWebGL()) {
        setMode("webgl");
      } else {
        // No WebGL / reduced motion: the static globe is the final visual.
        markGlobeReady();
      }
    };

    // Start right after first paint (yielding briefly to the hero text), even
    // when the globe is still below the fold on small phones, so it is ready
    // by the time the visitor scrolls to it.
    if (typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(init, { timeout: 400 });
    } else {
      timer = window.setTimeout(init, 120);
    }

    return () => {
      cancelled = true;
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  return (
    <div ref={containerRef} className="relative mx-auto aspect-square w-full max-w-[560px]" aria-hidden="true">
      <StaticGlobe hidden={mode === "webgl" && ready} />
      {mode === "webgl" ? (
        <div className={`absolute inset-0 transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"}`}>
          <HeroGlobeCanvas
            onReady={() => {
              setReady(true);
              markGlobeReady();
            }}
            onFail={() => {
              setMode("fallback");
              setReady(false);
              markGlobeReady();
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
