import type { ZodError } from "zod";

/** Client-safe helpers to turn a ZodError into friendly strings. */

export function firstZodMessage(error: ZodError, fallback = "Please check the highlighted fields."): string {
  const issue = error.issues[0];
  if (!issue) return fallback;
  const path = issue.path
    .filter((part) => typeof part === "string" || typeof part === "number")
    .map(String)
    .join(".");
  return path ? `${path}: ${issue.message}` : issue.message;
}

/** Map each invalid top-level field to its first error message. */
export function zodFieldErrors(error: ZodError, topLevelOnly = false): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const parts = issue.path.map(String).filter(Boolean);
    const key = topLevelOnly ? (parts[0] ?? "_form") : parts.join(".") || "_form";
    if (!(key in result)) result[key] = issue.message;
  }
  return result;
}
