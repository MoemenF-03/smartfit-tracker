/**
 * Locale primitives.
 *
 * Deliberately free of `next/headers`, `next/server` and `server-only`: this
 * module is imported by the edge middleware, by Server Components AND by Client
 * Components. Same constraint — and same reason — as `constants.ts`.
 */

export const LOCALES = ["en", "ar", "fr"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export const LOCALE_DIR: Record<Locale, "ltr" | "rtl"> = {
  en: "ltr",
  fr: "ltr",
  ar: "rtl",
};

/** A language picker always names each language in that language. Never translated. */
export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  ar: "العربية",
  fr: "Français",
};

/**
 * The BCP-47 tag handed to Intl and date-fns.
 *
 * Arabic is pinned to Western digits. Two reasons, and the first is the one
 * that decides it: `font-variant-numeric: tabular-nums` — which `.sf-tabular`
 * relies on at 60+ call sites and every chart axis — has no effect on
 * Arabic-Indic digits in the fonts we ship, so every aligned column and tick
 * scale would silently lose its alignment. Second, Maghreb Arabic writes ١٢٣ as
 * 123 in everyday use anyway.
 */
export const INTL_LOCALE: Record<Locale, string> = {
  en: "en-US",
  fr: "fr-FR",
  ar: "ar-u-nu-latn",
};

/**
 * Whether time-series plots mirror in RTL.
 *
 * They do not. The surrounding UI mirrors, but the plot area keeps time running
 * left→right: the axis carries Western digits (see INTL_LOCALE), mirroring
 * would invert the tooltip edge-flip logic in chart-core and the −90°-rotated
 * ProgressRing, and Arabic data products broadly leave time axes alone.
 * One constant so the decision is one line to revisit, not a refactor.
 */
export const MIRROR_TIME_AXIS_IN_RTL = false;

/**
 * Pick the best supported locale from an `Accept-Language` header.
 *
 * Hand-rolled rather than pulling `negotiator` + `@formatjs/intl-localematcher`
 * into the edge bundle for a three-way lookup. Primary-subtag matching is
 * enough here: it catches ar-EG, fr-CA and en-GB correctly.
 */
export function negotiateLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;

  const ranked = acceptLanguage
    .split(",")
    .slice(0, 10) // defensive: the header is attacker-controlled
    .map((part) => {
      const [tag, ...params] = part.split(";");
      const qParam = params.find((p) => p.trim().startsWith("q="));
      const q = qParam ? Number(qParam.trim().slice(2)) : 1;
      return { tag: (tag ?? "").trim().toLowerCase(), q: Number.isFinite(q) ? q : 0 };
    })
    .filter((entry) => entry.tag.length > 0 && entry.q > 0)
    .sort((a, b) => b.q - a.q);

  for (const { tag } of ranked) {
    const primary = tag.split("-")[0];
    if (isLocale(primary)) return primary;
  }
  return DEFAULT_LOCALE;
}
