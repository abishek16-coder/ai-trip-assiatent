// Copies MapLibre GL JS's web worker into /public so MapLibre can load it in
// Next.js (Turbopack/webpack do not emit MapLibre's own `new URL(..., import.meta.url)`
// worker reference from inside node_modules).
//
// Runs automatically via `postinstall`, `predev` and `prebuild`.
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "node_modules", "maplibre-gl", "dist", "maplibre-gl-worker.mjs");
const outDir = join(root, "public");
const target = join(outDir, "maplibre-gl-worker.mjs");

if (!existsSync(source)) {
  console.warn("[copy-maplibre-worker] maplibre-gl is not installed yet; skipping worker copy.");
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });

const sourceSize = statSync(source).size;
const targetSize = existsSync(target) ? statSync(target).size : -1;
if (sourceSize !== targetSize) {
  copyFileSync(source, target);
  console.log(`[copy-maplibre-worker] copied maplibre-gl-worker.mjs (${sourceSize} bytes) to public/`);
}
