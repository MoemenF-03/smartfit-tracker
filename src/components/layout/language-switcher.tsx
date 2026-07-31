"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { Check, Languages } from "lucide-react";

import { LOCALE_COOKIE } from "@/lib/constants";
import { DEFAULT_LOCALE, isLocale, LOCALES, LOCALE_LABELS, type Locale } from "@/lib/locale";
import { cn } from "@/lib/utils";

/**
 * Language picker.
 *
 * Writes the cookie from the client and asks for a soft refresh — the same
 * pattern `TimezoneSync` already uses and which is proven in this codebase. No
 * server action, and deliberately no Supabase write: the switcher renders on
 * the signed-out auth screens too, where there is no user to write to.
 *
 * Consequence worth knowing: the preference is per-device, so signing in on a
 * new browser re-negotiates from Accept-Language rather than restoring a stored
 * choice. Moving it to `profiles` later is additive.
 */
export function LanguageSwitcher({ className }: { className?: string }) {
  const router = useRouter();
  const active = useLocale();
  const current: Locale = isLocale(active) ? active : DEFAULT_LOCALE;
  const [pending, startTransition] = useTransition();
  const t = useTranslations("common");

  function choose(next: Locale) {
    if (next === current) return;
    document.cookie = `${LOCALE_COOKIE}=${next};path=/;max-age=31536000;samesite=lax`;
    startTransition(() => router.refresh());
  }

  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-xl border border-line bg-ink-850 p-1",
        pending && "opacity-60",
        className,
      )}
      role="group"
      aria-label={t("language")}
    >
      <Languages
        className="ms-1.5 size-3.5 shrink-0 text-fg-faint"
        aria-hidden="true"
        strokeWidth={1.85}
      />
      {LOCALES.map((locale) => {
        const selected = locale === current;
        return (
          <button
            key={locale}
            type="button"
            lang={locale}
            onClick={() => choose(locale)}
            aria-current={selected ? "true" : undefined}
            className={cn(
              "flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-medium transition-colors",
              selected ? "bg-ink-700 text-fg" : "text-fg-faint hover:text-fg-muted",
            )}
          >
            {selected && <Check className="size-3" aria-hidden="true" strokeWidth={3} />}
            {LOCALE_LABELS[locale]}
          </button>
        );
      })}
    </div>
  );
}
