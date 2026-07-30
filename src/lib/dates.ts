import { cookies } from "next/headers";
import { addDays, format, subDays } from "date-fns";

import { TIMEZONE_COOKIE } from "@/lib/constants";
import { parseDateOnly } from "@/lib/format";

/**
 * The timezone problem.
 *
 * The server runs in UTC; "today" for a lifter in Sydney or Los Angeles is a
 * different calendar day. `TimezoneSync` (rendered in the app shell) writes the
 * browser's UTC offset into the `sf_tzo` cookie on first paint, and every
 * server-side "today" is derived from it. Before the cookie exists we fall back
 * to UTC, then the sync triggers a soft refresh with the real value.
 */

export function toISODate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/** Today's date in the viewer's local timezone, as `yyyy-MM-dd`. */
export async function getToday(): Promise<string> {
  const store = await cookies();
  const raw = store.get(TIMEZONE_COOKIE)?.value;
  const offsetMinutes = raw !== undefined && raw !== "" ? Number(raw) : 0;
  const offset = Number.isFinite(offsetMinutes) ? offsetMinutes : 0;
  // getTimezoneOffset() is minutes *behind* UTC, hence the subtraction.
  return new Date(Date.now() - offset * 60_000).toISOString().slice(0, 10);
}

/** Current local hour (0–23), used for the dashboard greeting. */
export async function getLocalHour(): Promise<number> {
  const store = await cookies();
  const raw = store.get(TIMEZONE_COOKIE)?.value;
  const offsetMinutes = raw !== undefined && raw !== "" ? Number(raw) : 0;
  const offset = Number.isFinite(offsetMinutes) ? offsetMinutes : 0;
  return new Date(Date.now() - offset * 60_000).getUTCHours();
}

/** Validate a `?date=` param, falling back to today when it is absent or junk. */
export async function resolveDateParam(value: string | undefined): Promise<string> {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = parseDateOnly(value);
    if (!Number.isNaN(parsed.getTime())) return value;
  }
  return getToday();
}

export function shiftDate(iso: string, days: number): string {
  return toISODate(addDays(parseDateOnly(iso), days));
}

/** Inclusive list of the `days` dates ending at `endISO`, oldest first. */
export function dateRange(endISO: string, days: number): string[] {
  const end = parseDateOnly(endISO);
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i--) out.push(toISODate(subDays(end, i)));
  return out;
}

/** Monday-anchored week containing `iso`. */
export function weekRange(iso: string): { start: string; end: string; days: string[] } {
  const date = parseDateOnly(iso);
  const dayOfWeek = (date.getDay() + 6) % 7; // Monday = 0
  const start = subDays(date, dayOfWeek);
  const days = Array.from({ length: 7 }, (_, i) => toISODate(addDays(start, i)));
  return { start: days[0]!, end: days[6]!, days };
}
