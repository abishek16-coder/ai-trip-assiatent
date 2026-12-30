import { cn } from "@/lib/utils";

/**
 * Payanam emblem inspired by the coastal van + palm trees + sunset logo.
 */
export function PayanamLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("size-9 shrink-0", className)}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="#FFFFFF" stroke="#E5E5E5" strokeWidth="2" />
      {/* Sunset sun */}
      <circle cx="43" cy="25" r="11" fill="#F59E0B" />
      {/* Cloud cutouts & birds */}
      <path d="M33 23.5c2.2 0 3.5-1.2 5.5-1.2s3.2 1.2 5.5 1.2h6v2.2H33v-2.2Z" fill="#FFFFFF" />
      <path d="M38 19.5c.9.7 1.8.7 2.7 0" stroke="#111111" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M46 21c.8.6 1.6.6 2.4 0" stroke="#111111" strokeWidth="1.2" strokeLinecap="round" />

      {/* Palm tree 1 (tall) */}
      <path d="M23 41c.2-7.5 1.6-14 4-19" stroke="#111111" strokeWidth="2.4" strokeLinecap="round" />
      <path
        d="M27 22c-3.5-2.5-7.5-1.5-9.5 1.2 3-.6 6-.2 8.5 1.3M27 22c-2-4-5.5-5.8-8.8-5 3 .8 5.4 2.4 7.3 4.8M27 22c1.5-4 4.8-6 8.2-5.4-2.8 1-5 2.7-6.6 5.2M27 22c3.5-1.6 7-.6 9.2 2-3-.9-6-.5-8.4 1"
        fill="#111111"
      />

      {/* Palm tree 2 (smaller) */}
      <path d="M16.5 41c0-4.8.7-9 2.2-12.5" stroke="#111111" strokeWidth="1.9" strokeLinecap="round" />
      <path
        d="M18.7 28.5c-2.6-1.8-5.5-1-7 1 2.2-.5 4.4-.2 6.2.9M18.7 28.5c-1.4-2.8-4-4.1-6.4-3.5 2.2.6 4 1.8 5.3 3.5M18.7 28.5c1.3-2.7 3.8-4 6.1-3.5-2.1.7-3.8 1.9-5 3.6"
        fill="#111111"
      />

      {/* Road shadow */}
      <ellipse cx="32" cy="47.5" rx="22" ry="2.2" fill="#111111" />

      {/* White travel van */}
      <path
        d="M16 44.5v-4.2c0-1.2.4-2.3 1.2-3.2l3.8-4.5c.8-.9 1.9-1.4 3.1-1.4h19.7c2 0 3.7 1.6 3.7 3.6v9.7c0 .8-.7 1.5-1.5 1.5H17.5c-.8 0-1.5-.7-1.5-1.5Z"
        fill="#FFFFFF"
        stroke="#111111"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Van windows */}
      <path d="M19.2 37.3 22 34h4.5v3.3h-7.3Z" fill="#111111" />
      <rect x="28.5" y="34" width="16" height="3.3" rx="0.8" fill="#111111" />
      {/* Van wheels */}
      <circle cx="24" cy="45.5" r="3" fill="#FFFFFF" stroke="#111111" strokeWidth="1.8" />
      <circle cx="24" cy="45.5" r="1" fill="#111111" />
      <circle cx="41.5" cy="45.5" r="3" fill="#FFFFFF" stroke="#111111" strokeWidth="1.8" />
      <circle cx="41.5" cy="45.5" r="1" fill="#111111" />
    </svg>
  );
}
