"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { formatDateRelative, parseDateOnly } from "@/lib/format";
import { cn } from "@/lib/utils";

function shift(iso: string, days: number): string {
  const date = parseDateOnly(iso);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

/**
 * Browse any day. The selected date lives in the URL, so a particular day is
 * linkable, refreshable and survives the back button.
 */
export function DateNavigator({ date, today }: { date: string; today: string }) {
  const t = useTranslations("nutrition");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const goTo = (next: string) => {
    startTransition(() => {
      router.push(next === today ? "/nutrition" : `/nutrition?date=${next}`);
    });
  };

  const isToday = date === today;
  // The future holds no meals — don't let people walk into it.
  const canGoForward = date < today;

  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-xl border border-line bg-ink-900 p-1",
        pending && "opacity-60",
      )}
    >
      <button
        type="button"
        onClick={() => goTo(shift(date, -1))}
        aria-label={t("previousDay")}
        className="grid size-9 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-ink-800 hover:text-fg"
      >
        <ChevronLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
      </button>

      <div className="relative min-w-[7.5rem] px-2 text-center">
        <span className="pointer-events-none block text-[13px] font-medium text-fg">
          {formatDateRelative(date, locale, { today: tc("today"), yesterday: tc("yesterday") })}
        </span>
        {/* Native picker overlaid so any date is one tap away. */}
        <input
          type="date"
          value={date}
          max={today}
          onChange={(event) => event.target.value && goTo(event.target.value)}
          aria-label={t("pickDate")}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </div>

      <button
        type="button"
        onClick={() => canGoForward && goTo(shift(date, 1))}
        disabled={!canGoForward}
        aria-label={t("nextDay")}
        className="grid size-9 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-ink-800 hover:text-fg disabled:pointer-events-none disabled:opacity-30"
      >
        <ChevronRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
      </button>

      {!isToday && (
        <button
          type="button"
          onClick={() => goTo(today)}
          className="ml-1 rounded-lg px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-volt transition-colors hover:bg-volt/10"
        >
          {tc("today")}
        </button>
      )}
    </div>
  );
}
