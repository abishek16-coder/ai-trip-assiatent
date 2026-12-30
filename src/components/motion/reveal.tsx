"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

const EASE_OUT = "cubic-bezier(0.2, 0.65, 0.25, 1)";
const STAGGER_MS = 70;
const MAX_STAGGER_SLOTS = 6;

// Elements that scroll into view in the same frame are staggered relative to
// each other. A lone element (the common case mid-scroll) animates immediately.
let batch = { at: 0, count: 0 };

function nextStaggerSlot(index: number): number {
  const now = typeof performance !== "undefined" ? performance.now() : 0;
  const sameBatch = now - batch.at < 90;
  const slot = sameBatch ? batch.count : 0;
  batch = { at: now, count: slot + 1 };
  return Math.min(slot, index, MAX_STAGGER_SLOTS);
}

/**
 * Staggered scroll reveal: fades up 20px over 500ms (ease-out), 70ms apart
 * for elements entering together, once per element.
 *
 * Content is visible by default so print, full-page capture, no-JS and
 * reduced-motion visitors always see it. Only elements inside the first
 * viewport are pre-marked hidden by the boot script in layout.tsx (before
 * first paint, so there is no flash) and get the full 0 → 1 fade.
 *
 * Everything below the fold is already visible, so its reveal is a gentle
 * 16px rise from 0.88 opacity — never a visible-then-hidden flash, and never
 * stuck at opacity 0 if the observer hasn't fired yet.
 */
export function Reveal({
  children,
  index = 0,
  className = "",
  style,
}: {
  children: ReactNode;
  index?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const show = () => node.removeAttribute("data-reveal-hidden");

    if (
      typeof IntersectionObserver === "undefined" ||
      typeof node.animate !== "function" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      show();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.disconnect();

          const preHidden = node.hasAttribute("data-reveal-hidden");
          const animation = preHidden
            ? node.animate(
                [
                  { opacity: 0, transform: "translateY(20px)" },
                  { opacity: 1, transform: "translateY(0)" },
                ],
                {
                  duration: 500,
                  delay: nextStaggerSlot(index) * STAGGER_MS,
                  easing: EASE_OUT,
                  fill: "backwards",
                },
              )
            : node.animate(
                [
                  { opacity: 0.88, transform: "translateY(16px)" },
                  { opacity: 1, transform: "translateY(0)" },
                ],
                { duration: 420, easing: EASE_OUT },
              );

          if (preHidden) {
            // The backwards fill holds opacity 0 during the stagger delay, so
            // the hidden marker can be dropped in the same frame.
            show();
            animation.finished
              .catch(() => undefined)
              .finally(() => {
                // Safety net: never leave content invisible if the animation is
                // cancelled mid-flight.
                show();
              });
          }
        }
      },
      { threshold: 0, rootMargin: "0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [index]);

  return (
    <div
      ref={ref}
      data-reveal=""
      suppressHydrationWarning
      className={className}
      style={style}
    >
      {children}
    </div>
  );
}
