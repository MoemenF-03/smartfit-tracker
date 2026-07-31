import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import { LOCALE_COOKIE } from "@/lib/constants";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/locale";

import en from "../../messages/en.json";

/**
 * next-intl in "without i18n routing" mode: the locale comes from a cookie, so
 * every URL in the app stays byte-identical. That was a deliberate choice — the
 * auth redirects, the `?next=` round trip, the Supabase confirmation callback
 * and its redirect allowlist were all hard-won and none of them need touching.
 *
 * DO NOT import from `next-intl/navigation`, and DO NOT add `createMiddleware`
 * from `next-intl/middleware`. Both pull in routing config and would start
 * rewriting URLs, which is exactly what this setup avoids. Keep using `Link`
 * from `next/link` and `redirect`/`useRouter` from `next/navigation`.
 *
 * The `requestLocale` argument is meaningless here (it is populated by the
 * routing middleware or a `[locale]` segment), so it is ignored.
 *
 * Cost, stated plainly: reading cookies() makes every route that touches i18n
 * dynamic. The app was already almost entirely dynamic — only /login, /signup
 * and /setup lose static rendering.
 */

type Messages = Record<string, unknown>;

/**
 * Overlay a partial translation onto the English catalog.
 *
 * This is what makes translating incrementally safe: a key that ar.json has not
 * reached yet renders the English string, not `nav.dashboard` and not a crash.
 * Empty strings are treated as untranslated so a placeholder never ships.
 */
function withEnglishFallback(translated: Messages, base: Messages): Messages {
  const out: Messages = { ...base };

  for (const [key, value] of Object.entries(translated)) {
    const baseValue = out[key];
    if (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      baseValue !== null &&
      typeof baseValue === "object" &&
      !Array.isArray(baseValue)
    ) {
      out[key] = withEnglishFallback(value as Messages, baseValue as Messages);
    } else if (typeof value === "string" ? value.trim().length > 0 : value !== undefined) {
      out[key] = value;
    }
  }

  return out;
}

async function loadMessages(locale: Locale): Promise<Messages> {
  if (locale === DEFAULT_LOCALE) return en as Messages;

  try {
    const translated = (await import(`../../messages/${locale}.json`)).default as Messages;
    return withEnglishFallback(translated, en as Messages);
  } catch {
    // A missing or malformed catalog must not take the app down.
    return en as Messages;
  }
}

export default getRequestConfig(async () => {
  const store = await cookies();
  const raw = store.get(LOCALE_COOKIE)?.value;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;

  return { locale, messages: await loadMessages(locale) };
});
