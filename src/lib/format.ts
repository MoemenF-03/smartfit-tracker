import { format, isToday, isYesterday, parseISO } from "date-fns";
import { ar as arLocale, fr as frLocale } from "date-fns/locale";
import type { Locale as DateFnsLocale } from "date-fns";

import { DEFAULT_LOCALE, INTL_LOCALE, isLocale, type Locale } from "@/lib/locale";

/**
 * Locale-aware formatting.
 *
 * Every function takes an OPTIONAL locale and defaults to English, so existing
 * call sites keep compiling while surfaces are migrated one at a time.
 *
 * Digits are always Western — `INTL_LOCALE` pins Arabic to `ar-u-nu-latn`
 * because `tabular-nums` is a no-op for Arabic-Indic numerals, and every
 * aligned column and chart axis in this app depends on it.
 */

const DATE_LOCALES: Partial<Record<Locale, DateFnsLocale>> = {
  ar: arLocale,
  fr: frLocale,
};

function tag(locale?: string): string {
  return isLocale(locale) ? INTL_LOCALE[locale] : INTL_LOCALE[DEFAULT_LOCALE];
}

/** The date-fns locale object for a UI locale, or undefined for English. */
export function dateFnsLocaleFor(locale?: string): DateFnsLocale | undefined {
  return isLocale(locale) ? DATE_LOCALES[locale] : undefined;
}

// Formatter construction is not free and these are called in list loops.
const numberCache = new Map<string, Intl.NumberFormat>();

function integerFor(locale?: string): Intl.NumberFormat {
  const key = `i:${tag(locale)}`;
  let fmt = numberCache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(tag(locale), { maximumFractionDigits: 0 });
    numberCache.set(key, fmt);
  }
  return fmt;
}

function oneDecimalFor(locale?: string): Intl.NumberFormat {
  const key = `d:${tag(locale)}`;
  let fmt = numberCache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(tag(locale), {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    numberCache.set(key, fmt);
  }
  return fmt;
}

const integer = integerFor();
const oneDecimal = oneDecimalFor();

export function formatNumber(value: number, locale?: string): string {
  return integerFor(locale).format(Math.round(value));
}

export function formatKcal(value: number): string {
  return `${integer.format(Math.round(value))}`;
}

export function formatGrams(value: number, locale?: string): string {
  return `${integerFor(locale).format(Math.round(value))}g`;
}

export function formatWeight(kg: number, locale?: string): string {
  return `${oneDecimalFor(locale).format(kg)} kg`;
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

export function formatDateLong(iso: string, locale?: string): string {
  return format(parseDateOnly(iso), "EEEE, d MMMM", { locale: dateFnsLocaleFor(locale) });
}

export function formatDateShort(iso: string, locale?: string): string {
  return format(parseDateOnly(iso), "d MMM yyyy", { locale: dateFnsLocaleFor(locale) });
}

/** "Today" / "Yesterday" / "Mon 14 Jul" — for date navigators and lists. */
/**
 * "Today" / "Yesterday" / "Mon 14 Jul".
 *
 * The two relative words are the caller's to translate — pass them in — because
 * this module has no translation context and must stay importable from the edge
 * middleware and from Client Components alike.
 */
export function formatDateRelative(
  iso: string,
  locale?: string,
  words?: { today: string; yesterday: string },
): string {
  const date = parseDateOnly(iso);
  if (isToday(date)) return words?.today ?? "Today";
  if (isYesterday(date)) return words?.yesterday ?? "Yesterday";
  return format(date, "EEE d MMM", { locale: dateFnsLocaleFor(locale) });
}

export function formatDayTick(iso: string, locale?: string): string {
  return format(parseDateOnly(iso), "d MMM", { locale: dateFnsLocaleFor(locale) });
}

/**
 * Which greeting the wall clock calls for, as a message key under `dashboard`.
 * Returning a key rather than prose is what lets the caller translate it.
 */
export function greetingKeyFor(hour: number): "greetingLate" | "greetingMorning" | "greetingAfternoon" | "greetingEvening" {
  if (hour < 5) return "greetingLate";
  if (hour < 12) return "greetingMorning";
  if (hour < 18) return "greetingAfternoon";
  return "greetingEvening";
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
