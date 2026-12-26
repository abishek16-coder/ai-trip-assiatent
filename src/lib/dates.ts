/**
 * Calendar-date helpers. Trip dates are plain `YYYY-MM-DD` strings and are
 * always interpreted in UTC so server and browser agree on the day.
 */

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseIsoDate(value: string): Date | null {
  if (!ISO_DATE_RE.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  // Reject rolled-over dates like 2027-02-31.
  if (date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysIso(value: string, days: number): string {
  const date = parseIsoDate(value);
  if (!date) return value;
  date.setUTCDate(date.getUTCDate() + days);
  return toIsoDate(date);
}

/** Inclusive number of calendar days between two ISO dates. Returns 0 if invalid or reversed. */
export function countTripDays(start: string, end: string): number {
  const startDate = parseIsoDate(start);
  const endDate = parseIsoDate(end);
  if (!startDate || !endDate) return 0;
  const diff = Math.round((endDate.getTime() - startDate.getTime()) / 86_400_000) + 1;
  return diff > 0 ? diff : 0;
}

export function tripDateList(start: string, end: string): string[] {
  const total = countTripDays(start, end);
  if (total <= 0 || total > 60) return [];
  return Array.from({ length: total }, (_, index) => addDaysIso(start, index));
}

export function formatDate(
  isoDate: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" },
): string {
  const date = parseIsoDate(isoDate);
  if (!date) return isoDate;
  return new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "UTC" }).format(date);
}

export function formatDayDate(isoDate: string): string {
  return formatDate(isoDate, { weekday: "short", day: "numeric", month: "short" });
}

export function formatDateRange(start: string, end: string): string {
  if (!parseIsoDate(start) || !parseIsoDate(end)) return `${start} – ${end}`;
  if (start === end) return formatDate(start);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  const startText = formatDate(start, sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
  return `${startText} – ${formatDate(end)}`;
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
}

/** Today's date in the server's local timezone as `YYYY-MM-DD`. */
export function todayIsoLocal(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function nextWeekendIso(): { start: string; end: string } {
  const today = todayIsoLocal();
  return { start: addDaysIso(today, 14), end: addDaysIso(today, 17) };
}
