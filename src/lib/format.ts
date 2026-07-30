import { format, isToday, isYesterday, parseISO } from "date-fns";

const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatNumber(value: number): string {
  return integer.format(Math.round(value));
}

export function formatKcal(value: number): string {
  return `${integer.format(Math.round(value))}`;
}

export function formatGrams(value: number): string {
  return `${integer.format(Math.round(value))}g`;
}

export function formatWeight(kg: number): string {
  return `${oneDecimal.format(kg)} kg`;
}

/** Signed value with an explicit + so a surplus reads as a surplus. */
export function formatSigned(value: number, unit = ""): string {
  const rounded = Math.round(value);
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${integer.format(rounded)}${unit}`;
}

/** 4210 → "4.2k" for axis ticks where space is tight. */
export function formatCompact(value: number): string {
  if (Math.abs(value) >= 1000) {
    const k = value / 1000;
    return `${Math.round(k * 10) / 10}k`;
  }
  return integer.format(Math.round(value));
}

/** Seconds → "1:04:09" or "4:09". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  const mm = hours > 0 ? String(minutes).padStart(2, "0") : String(minutes);
  return hours > 0
    ? `${hours}:${mm}:${String(seconds).padStart(2, "0")}`
    : `${mm}:${String(seconds).padStart(2, "0")}`;
}

/** Seconds → "48 min" for summary rows. */
export function formatDurationShort(totalSeconds: number): string {
  const minutes = Math.round(totalSeconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** "2026-07-27" → Date, without the UTC-shift trap of `new Date(string)`. */
export function parseDateOnly(iso: string): Date {
  return parseISO(`${iso}T00:00:00`);
}

export function formatDateLong(iso: string): string {
  return format(parseDateOnly(iso), "EEEE, d MMMM");
}

export function formatDateShort(iso: string): string {
  return format(parseDateOnly(iso), "d MMM yyyy");
}

/** "Today" / "Yesterday" / "Mon 14 Jul" — for date navigators and lists. */
export function formatDateRelative(iso: string): string {
  const date = parseDateOnly(iso);
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  return format(date, "EEE d MMM");
}

export function formatDayTick(iso: string): string {
  return format(parseDateOnly(iso), "d MMM");
}

/** Greeting that matches the wall clock, not the server clock. */
export function greetingFor(hour: number): string {
  if (hour < 5) return "Still up";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** First name only — "Alex Rivera" → "Alex". */
export function firstName(fullName: string | null | undefined): string {
  const trimmed = (fullName ?? "").trim();
  if (!trimmed) return "athlete";
  return trimmed.split(/\s+/)[0] ?? "athlete";
}

/** Two-letter avatar monogram. */
export function initials(fullName: string | null | undefined, email?: string | null): string {
  const source = (fullName ?? "").trim() || (email ?? "").trim();
  if (!source) return "SF";
  const parts = source.replace(/@.*$/, "").split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 0) return "SF";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
}
