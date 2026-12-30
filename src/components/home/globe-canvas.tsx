"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

type HeroGlobeCanvasProps = {
  onReady?: () => void;
  onFail?: () => void;
};

const CAMERA_Z = 4.4;

const CITIES: ReadonlyArray<{ name: string; lat: number; lon: number }> = [
  { name: "Delhi", lat: 28.61, lon: 77.21 },
  { name: "Udaipur", lat: 24.58, lon: 73.68 },
  { name: "Jaipur", lat: 26.91, lon: 75.79 },
  { name: "Leh", lat: 34.15, lon: 77.58 },
  { name: "Goa", lat: 15.49, lon: 73.83 },
  { name: "Kochi", lat: 9.93, lon: 76.27 },
  { name: "Varanasi", lat: 25.32, lon: 82.97 },
  { name: "Mumbai", lat: 19.08, lon: 72.88 },
  { name: "Dubai", lat: 25.2, lon: 55.27 },
  { name: "Singapore", lat: 1.35, lon: 103.82 },
  { name: "London", lat: 51.5, lon: -0.12 },
  { name: "Tokyo", lat: 35.68, lon: 139.69 },
  { name: "Bali", lat: -8.4, lon: 115.19 },
];

const ARCS: ReadonlyArray<readonly [number, number]> = [
  [0, 4], // Delhi → Goa
  [0, 3], // Delhi → Leh
  [0, 5], // Delhi → Kochi
  [0, 1], // Delhi → Udaipur
  [7, 8], // Mumbai → Dubai
  [0, 9], // Delhi → Singapore
  [8, 10], // Dubai → London
  [0, 11], // Delhi → Tokyo
  [0, 12], // Delhi → Bali
];

function toVec3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

/**
 * Photorealistic Three.js Earth globe using equirectangular planetary maps:
 * - Real color, normal, specular, clouds and night-lights textures
 * - Subtle ocean-only specular reflection
 * - Thin Fresnel blue atmosphere rim
 * - Drag-to-rotate with slow auto-rotation, India facing camera initially
 * - City markers and amber flight arcs attached to the Earth group
 */
export default function HeroGlobeCanvas({ onReady, onFail }: HeroGlobeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const readyRef = useRef(onReady);
  const failRef = useRef(onFail);

  useEffect(() => {
    readyRef.current = onReady;
    failRef.current = onFail;
  }, [onReady, onFail]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      failRef.current?.();
      return;
    }

    let disposed = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let texturesPending = 5;
    let texturesFailed = 0;
    let texturesReady = false;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    // One consistent camera distance at every stage size keeps the Earth,
    // atmosphere rim, city markers and flight arcs framed the same way.
    camera.position.set(0, 0, CAMERA_Z);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearAlpha(0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.setAttribute("aria-hidden", "true");
    container.appendChild(renderer.domElement);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // ---- Lighting: one side sun + soft ambient ----------------------------
    const sunDirection = new THREE.Vector3(-4.0, 1.4, 2.2).normalize();
    const sunLight = new THREE.DirectionalLight(0xfff8eb, 2.3);
    sunLight.position.copy(sunDirection).multiplyScalar(8);
    scene.add(sunLight);
    scene.add(new THREE.AmbientLight(0xcbdcf5, 0.28));

    // ---- Textures ---------------------------------------------------------
    const loader = new THREE.TextureLoader();
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // The first frame is only shown once every map has loaded (or failed), so
    // the static SVG globe cross-fades straight into the finished Earth.
    const onTextureSettled = () => {
      texturesPending -= 1;
      if (texturesPending > 0) return;
      // Never reveal an untextured planet: if any map failed, keep the static
      // globe instead of flashing a blank sphere.
      if (texturesFailed > 0) {
        failRef.current?.();
        return;
      }
      texturesReady = true;
      if (reducedMotion) {
        renderFrame(0.016);
      } else if (onScreen && !document.hidden) {
        start();
      } else {
        // Offscreen or backgrounded: paint one textured frame right away so the
        // globe is ready (and the intro is released) the moment it is seen.
        renderFrame(0.016);
      }
    };

    const loadTex = (path: string, srgb: boolean) => {
      const tex = track(
        loader.load(
          path,
          onTextureSettled,
          undefined,
          () => {
            texturesFailed += 1;
            onTextureSettled();
          },
        ),
      );
      tex.anisotropy = maxAniso;
      if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const colorMap = loadTex("/textures/earth_atmos_2048.jpg", true);
    const normalMap = loadTex("/textures/earth_normal_2048.jpg", false);
    const specularMap = loadTex("/textures/earth_specular_2048.jpg", false);
    const cloudsMap = loadTex("/textures/earth_clouds_1024.png", true);
    const lightsMap = loadTex("/textures/earth_lights_2048.png", true);

    // ---- Earth group (rotates together: Earth, lights, cities, arcs) ------
    const globe = new THREE.Group();
    scene.add(globe);

    const earthGeo = track(new THREE.SphereGeometry(1, 64, 64));
    const earthMat = track(
      new THREE.MeshPhongMaterial({
        map: colorMap,
        normalMap,
        normalScale: new THREE.Vector2(0.8, 0.8),
        specularMap,
        specular: new THREE.Color(0x284b6e),
        shininess: 14,
      }),
    );
    globe.add(new THREE.Mesh(earthGeo, earthMat));

    // ---- Night-side city lights -------------------------------------------
    const lightsGeo = track(new THREE.SphereGeometry(1.002, 64, 64));
    const lightsMat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uLightsMap: { value: lightsMap },
          uSunDir: { value: sunDirection },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          void main() {
            vUv = uv;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uLightsMap;
          uniform vec3 uSunDir;
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          void main() {
            float sunDot = dot(normalize(vWorldNormal), normalize(uSunDir));
            float nightFactor = smoothstep(0.12, -0.22, sunDot);
            vec3 lights = texture2D(uLightsMap, vUv).rgb;
            gl_FragColor = vec4(lights * nightFactor * 1.15, 1.0);
          }
        `,
      }),
    );
    globe.add(new THREE.Mesh(lightsGeo, lightsMat));

    // ---- Clouds sphere (rotates slightly faster than Earth) ---------------
    const cloudsGeo = track(new THREE.SphereGeometry(1.012, 64, 64));
    const cloudsMat = track(
      new THREE.MeshPhongMaterial({
        map: cloudsMap,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    const cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
    globe.add(cloudsMesh);

    // ---- Thin blue Fresnel atmosphere rim ---------------------------------
    const atmoGeo = track(new THREE.SphereGeometry(1.045, 64, 64));
    const atmoMat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        uniforms: {},
        vertexShader: /* glsl */ `
          varying vec3 vNormal;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vNormal;
          void main() {
            float fresnel = pow(0.62 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 4.2);
            gl_FragColor = vec4(0.28, 0.62, 1.0, 1.0) * clamp(fresnel, 0.0, 1.0) * 0.55;
          }
        `,
      }),
    );
    scene.add(new THREE.Mesh(atmoGeo, atmoMat));

    // ---- City markers (attached to globe, occluded behind globe) ----------
    const cityGeo = track(new THREE.SphereGeometry(0.011, 12, 12));
    const cityMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        depthTest: true,
      }),
    );
    for (const city of CITIES) {
      const marker = new THREE.Mesh(cityGeo, cityMat);
      marker.position.copy(toVec3(city.lat, city.lon, 1.015));
      globe.add(marker);
    }

    // ---- Amber flight arcs + moving heads (attached to globe) -------------
    type ArcAnim = {
      material: THREE.MeshBasicMaterial;
      curve: THREE.QuadraticBezierCurve3;
      comet: THREE.Mesh;
      cometMat: THREE.MeshBasicMaterial;
      phase: number;
      speed: number;
    };
    const arcs: ArcAnim[] = [];
    const cometGeo = track(new THREE.SphereGeometry(0.015, 10, 10));

    ARCS.forEach(([fromIndex, toIndex], index) => {
      const from = CITIES[fromIndex];
      const to = CITIES[toIndex];
      const a = toVec3(from.lat, from.lon, 1.015);
      const b = toVec3(to.lat, to.lon, 1.015);
      const angular = a.distanceTo(b);
      const mid = a
        .clone()
        .add(b)
        .normalize()
        .multiplyScalar(1.015 + angular * 0.28);
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const tubeGeo = track(new THREE.TubeGeometry(curve, 56, 0.0036, 6, false));
      const tubeMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.72,
          depthTest: true,
          depthWrite: false,
        }),
      );
      globe.add(new THREE.Mesh(tubeGeo, tubeMat));

      const cometMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xfde68a,
          transparent: true,
          opacity: 0,
          depthTest: true,
          depthWrite: false,
        }),
      );
      const comet = new THREE.Mesh(cometGeo, cometMat);
      globe.add(comet);

      arcs.push({
        material: tubeMat,
        curve,
        comet,
        cometMat,
        phase: (index * 0.37) % 1,
        speed: 0.1 + (index % 3) * 0.025,
      });
    });

    // ---- Interaction: slow auto-rotation + drag to rotate (no zoom) -------
    // Start with India (lon ~78°E, lat ~21°N) facing the camera.
    const INITIAL_Y = 2.93;
    const INITIAL_X = 0.28;
    let rotY = INITIAL_Y;
    let rotX = INITIAL_X;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let elapsed = 0;
    let frame = 0;
    let running = false;
    let onScreen = false;
    let announced = false;

    const canvas = renderer.domElement;

    const onPointerDown = (event: PointerEvent) => {
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      rotY += dx * 0.0055;
      rotX = Math.max(-1.1, Math.min(1.1, rotX + dy * 0.0055));
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
    };

    const applyArcs = (time: number, progress: number) => {
      arcs.forEach((arc, index) => {
        const reveal = Math.max(0, Math.min(1, progress * 1.4 - index * 0.08));
        arc.material.opacity = 0.72 * reveal;
        const t = (time * arc.speed + arc.phase) % 1;
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const pos = arc.curve.getPoint(eased);
        arc.comet.position.copy(pos);
        const edgeFade = Math.min(1, Math.sin(t * Math.PI) * 2.2);
        arc.cometMat.opacity = reveal * edgeFade;
      });
    };

    const renderFrame = (dt: number) => {
      if (reducedMotion) {
        globe.rotation.y = INITIAL_Y;
        globe.rotation.x = INITIAL_X;
        applyArcs(0.2, 1);
      } else {
        elapsed += dt;
        if (!dragging) {
          rotY += dt * 0.045;
        }
        cloudsMesh.rotation.y += dt * 0.015;
        globe.rotation.y = rotY;
        globe.rotation.x = rotX;
        applyArcs(elapsed, Math.min(1, 0.55 + elapsed / 1.2));
      }
      renderer.render(scene, camera);
      if (!announced && texturesReady) {
        announced = true;
        readyRef.current?.();
      }
    };

    let last = performance.now();
    const tick = (now: number) => {
      if (!running || disposed) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      renderFrame(dt);
      frame = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (running || disposed || reducedMotion || !texturesReady) return;
      if (!onScreen || document.hidden) return;
      running = true;
      last = performance.now();
      frame = window.requestAnimationFrame(tick);
    };

    const stop = () => {
      running = false;
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
    };

    // ---- Sizing: rAF-throttled, skips no-op ResizeObserver notifications --
    let resizeFrame = 0;
    let lastWidth = 0;
    let lastHeight = 0;
    let lastDpr = 0;

    const applyResize = () => {
      resizeFrame = 0;
      if (disposed) return;
      const width = container.clientWidth || 1;
      const height = container.clientHeight || 1;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (width === lastWidth && height === lastHeight && dpr === lastDpr) return;
      lastWidth = width;
      lastHeight = height;
      lastDpr = dpr;
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      // When the loop is paused (offscreen or reduced motion) keep the canvas in sync.
      if (!running) renderFrame(0);
    };

    const scheduleResize = () => {
      if (resizeFrame || disposed) return;
      resizeFrame = window.requestAnimationFrame(applyResize);
    };

    applyResize();
    const resizeObserver = new ResizeObserver(scheduleResize);
    resizeObserver.observe(container);
    window.addEventListener("resize", scheduleResize);

    const intersection = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          onScreen = entry.isIntersecting;
          if (onScreen) start();
          else stop();
        }
      },
      { threshold: 0.05 },
    );
    intersection.observe(container);

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };

    if (!reducedMotion) {
      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      canvas.addEventListener("pointerup", onPointerUp);
      canvas.addEventListener("pointercancel", onPointerUp);
    }
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      stop();
      if (resizeFrame) window.cancelAnimationFrame(resizeFrame);
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener("resize", scheduleResize);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      document.removeEventListener("visibilitychange", onVisibility);
      for (const item of disposables) {
        try {
          item.dispose();
        } catch {
          // Best-effort cleanup.
        }
      }
      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch {
        // Context may already be gone.
      }
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="pointer-events-auto absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
      aria-hidden="true"
    />
  );
}
